import type { WalletApi } from "@concordium/browser-wallet-api-helpers";
import { hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { cardBytes, cardSha256, cardUrl } from "../card";
import type { EvmAgent } from "../domain";
import { fail, ok } from "../result";
import { agentsOwnedBy, formatEth, ownerOf, readJobs } from "../wallets/base";
import * as evm from "../wallets/evm";
import * as reg from "../wallets/registryBuilders";
import { waitFinalized } from "../wallets/finality";
import { liveAdapter } from "./live";
import type { QuorrelAdapter } from "./types";

/** Contract errors a claim can hit, by selector, in words a user can act on. */
const CLAIM_ERRORS: Record<string, string> = {
  [evm.selector("NotAnswerable(uint256)")]: "QuorrelGate found no answerable mark for this agent",
  [evm.selector("NotAgentOwner(uint256)")]: "the connected wallet does not own this agent",
  [evm.selector("JobNotOpen(uint256)")]: "this job is already claimed or cancelled",
  [evm.selector("UnknownJob(uint256)")]: "this job does not exist",
  [evm.selector("PaymentFailed()")]: "the reward could not be paid to the connected wallet",
};
export const describeClaimRevert = (data: string) => {
  const reason = CLAIM_ERRORS[data.slice(0, 10).toLowerCase()];
  return `BountyBoard refused the claim: ${reason ?? "the contract reverted"}.`;
};

/** The Concordium SDK loads WebAssembly on import, so it is fetched in the browser at first wallet use, never on the server. */
const loadCcd = () => import("../wallets/concordium");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Everything real: reads through the attester and Base, writes through MetaMask on Base Sepolia and Concordium
 * Wallet for Web on Concordium testnet. Builder answers are checked (registryBuilders) before any wallet prompt.
 */
export function realAdapter(attesterUrl: string, bountyBoard: string): QuorrelAdapter {
  const reads = liveAdapter(attesterUrl);
  let evmAccount: { address: string; publicKey: string } | null = null;
  let ccdWallet: { api: WalletApi; account: string } | null = null;
  let pending: { agent: EvmAgent } | null = null;

  const needEvm = () => (evmAccount ? null : fail("NO_WALLET", "Connect the wallet that holds the agent key first."));
  const needCcd = () => (ccdWallet ? null : fail("NO_WALLET", "Connect your Concordium wallet first."));

  /** Polls the attester's public report until `done` holds (the attester runs every 15 s on a host that may sleep). */
  async function waitForReport(id: number, done: (status: string) => boolean, minutes: number) {
    for (const end = Date.now() + minutes * 60_000; Date.now() < end; await sleep(10_000)) {
      const r = await reads.getReport(String(id));
      if (r.ok && done(r.data.status)) return r;
    }
    return null;
  }

  return {
    ...reads,
    kind: "real",

    async connectEvm() {
      const eth = evm.injectedEthereum();
      if (!eth) return fail("NO_WALLET", "No Ethereum wallet found in this browser. Install MetaMask and reload.");
      const acct = await evm.connect(eth);
      if (!acct.ok) return acct;
      const net = await evm.ensureBaseSepolia(eth);
      if (!net.ok) return net;
      // CIS-8 binds the public key, which an address alone does not reveal: one signature recovers it.
      const sig = await evm.signBytes(eth, acct.data, utf8ToBytes(evm.revealMessage(acct.data)));
      if (!sig.ok) return sig;
      evmAccount = { address: acct.data, publicKey: sig.data.publicKey };
      return ok({ address: acct.data, network: "Base Sepolia" });
    },

    async connectConcordium() {
      const ccd = await loadCcd();
      const w = await ccd.detectWallet();
      if (!w.ok) return w;
      const acct = await ccd.connect(w.data);
      if (!acct.ok) return acct;
      ccdWallet = { api: w.data, account: acct.data };
      return ok({ address: acct.data, network: "Concordium testnet" });
    },

    async listOwnedAgents(owner) {
      const blocked = needEvm();
      if (blocked) return blocked;
      const ids = await agentsOwnedBy(owner.toLowerCase());
      if (!ids.ok) return ids;
      const agents: EvmAgent[] = [];
      for (const id of ids.data.slice(0, 10)) {
        const r = await reads.getReport(String(id));
        agents.push({
          erc8004Id: id,
          name: r.ok ? r.data.agent.name : `Agent ${id}`,
          description: r.ok ? r.data.agent.description : "",
          owner: owner.toLowerCase(),
          chainName: "Base Sepolia",
          chainId: evm.BASE_SEPOLIA.chainId,
        });
      }
      return ok(agents);
    },

    async canonicalBytes(account, agent) {
      const blocked = needEvm() ?? needCcd();
      if (blocked) return blocked;
      // The mark only counts when the bound key owns the agent, so refuse early rather than after two transactions.
      const owner = await ownerOf(agent.erc8004Id);
      if (!owner.ok) return owner;
      if (owner.data !== evmAccount!.address) {
        return fail("INVALID_INPUT", `ERC-8004 agent ${agent.erc8004Id} is not owned by the connected wallet.`);
      }
      pending = { agent };
      return reg.canonicalBytes(account, reg.evmKey(evmAccount!.publicKey));
    },

    async signWithAgentKey(hex) {
      const blocked = needEvm();
      if (blocked) return blocked;
      const eth = evm.injectedEthereum();
      if (!eth) return fail("NO_WALLET", "No Ethereum wallet found in this browser.");
      const sig = await evm.signBytes(eth, evmAccount!.address, hexToBytes(hex));
      if (!sig.ok) return sig;
      if (sig.data.publicKey !== evmAccount!.publicKey) return fail("INVALID_INPUT", "The wallet signed with a different key. Reconnect it.");
      return ok({ signature: sig.data.signature });
    },

    async bindKey(signature) {
      const ccd = await loadCcd();
      const blocked = needEvm() ?? needCcd();
      if (blocked) return blocked;
      const key = reg.evmKey(evmAccount!.publicKey);
      // Retrying must never pay twice: if the key is already bound to this account, the step is done.
      const bound = await reg.keyOwner(key);
      if (!bound.ok) return bound;
      if (bound.data === ccdWallet!.account) return ok({ tx: "" });
      if (bound.data) {
        return fail("INVALID_INPUT", `This agent key is already bound to another Concordium account (${bound.data.slice(0, 6)}…). Connect that account, or use another agent.`);
      }
      const built = await reg.buildCis8Register(ccdWallet!.account, key, signature);
      if (!built.ok) return built;
      const tx = await ccd.sendBuilt(ccdWallet!.api, ccdWallet!.account, built.data);
      if (!tx.ok) return tx;
      const final = await waitFinalized(attesterUrl, tx.data);
      return final.ok ? ok({ tx: tx.data }) : final;
    },

    async registerOnConcordium(agent) {
      const ccd = await loadCcd();
      const blocked = needEvm() ?? needCcd();
      if (blocked) return blocked;
      const key = reg.evmKey(evmAccount!.publicKey);
      const url = cardUrl(agent.erc8004Id);
      const sha = cardSha256(agent.erc8004Id);
      // Retrying must never register twice: an active entry for this key, this account and this card is the answer.
      const existing = await reg.findAgentByKey(ccdWallet!.account, key, url);
      if (!existing.ok) return existing;
      if (existing.data) {
        if (ccd.badgeOf(reg.tokenIdHex(existing.data.tokenId)) !== existing.data.badge) {
          return fail("INVALID_INPUT", "The registry returned a badge that does not match its token id.");
        }
        pending = { agent };
        return ok({ tx: "", badge: existing.data.badge, tokenId: existing.data.tokenId });
      }
      // The attester will fetch this URL and compare hashes; check the deployed card matches before writing it on chain.
      try {
        const served = new Uint8Array(await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).arrayBuffer());
        if (served.length !== cardBytes(agent.erc8004Id).length || served.some((b, i) => b !== cardBytes(agent.erc8004Id)[i])) {
          return fail("NETWORK", "The published agent card does not match this page's copy. Reload and try again.");
        }
      } catch {
        return fail("NETWORK", "Could not load the agent card to publish. Try again in a moment.");
      }
      const built = await reg.buildRegister(ccdWallet!.account, key, url, sha);
      if (!built.ok) return built;
      const tx = await ccd.sendBuilt(ccdWallet!.api, ccdWallet!.account, built.data);
      if (!tx.ok) return tx;
      const final = await waitFinalized(attesterUrl, tx.data);
      if (!final.ok) return final;
      const found = await reg.findAgentByKey(ccdWallet!.account, key, url);
      if (!found.ok) return found;
      if (!found.data) return fail("NOT_FOUND", "The registration finalized, but the registry does not show it yet. Reload in a minute.", tx.data);
      if (ccd.badgeOf(reg.tokenIdHex(found.data.tokenId)) !== found.data.badge) {
        return fail("INVALID_INPUT", "The registry returned a badge that does not match its token id.");
      }
      pending = { agent };
      return ok({ tx: tx.data, badge: found.data.badge, tokenId: found.data.tokenId });
    },

    async trackIssue(_badge, onProgress) {
      if (!pending) return fail("INVALID_INPUT", "Register the agent first.");
      onProgress({ step: "bound", done: true });
      const r = await waitForReport(pending.agent.erc8004Id, (s) => s === "answerable", 5);
      if (!r || !r.ok || !r.data.base) {
        return fail("NETWORK", "The attester has not written the mark yet. It retries every few minutes; check the agent page later.");
      }
      onProgress({ step: "verified", done: true });
      onProgress({ step: "written", done: true, tx: r.data.base.feedbackTx });
      return ok({ baseTx: r.data.base.feedbackTx });
    },

    async revoke(badge) {
      const ccd = await loadCcd();
      const blocked = needCcd();
      if (blocked) return blocked;
      const tokenId = ccd.tokenIdOfBadge(badge);
      if (tokenId === null) return fail("INVALID_INPUT", "That is not a badge from the testnet Agent Registry.");
      const built = await reg.buildRevoke(ccdWallet!.account, tokenId, "owner withdrew the agent");
      if (!built.ok) return built;
      const tx = await ccd.sendBuilt(ccdWallet!.api, ccdWallet!.account, built.data);
      if (!tx.ok) return tx;
      const final = await waitFinalized(attesterUrl, tx.data);
      if (!final.ok) return final;
      // The attester's mark list maps the badge to its ERC-8004 agent, so revoking works from any agent page.
      const before = await reads.getReport(badge);
      const id = before.ok ? before.data.agent.erc8004Id : pending?.agent.erc8004Id;
      const r = id === undefined ? null : await waitForReport(id, (s) => s === "revoked", 5);
      return ok({ concordiumTx: tx.data, baseTx: r && r.ok ? r.data.revocation?.baseTx ?? "" : "" });
    },

    async listJobs() {
      const jobs = await readJobs(bountyBoard);
      if (!jobs.ok) return jobs;
      return ok(jobs.data.filter((j) => j.status === "open").map((j) => ({ id: j.id, title: j.title, reward: formatEth(j.rewardWei), requiresAnswerable: true as const })));
    },

    async claimJob(jobId, erc8004Id) {
      const blocked = needEvm();
      if (blocked) return blocked;
      const eth = evm.injectedEthereum();
      if (!eth) return fail("NO_WALLET", "No Ethereum wallet found in this browser.");
      return evm.sendCall(eth, evmAccount!.address, bountyBoard, evm.encodeUintCall("claim(uint256,uint256)", [jobId, erc8004Id]), describeClaimRevert);
    },
  };
}
