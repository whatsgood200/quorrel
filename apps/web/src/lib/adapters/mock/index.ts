import type { AgentReport, EvmAgent, IssueProgress } from "../../domain";
import { fail, ok, type Result } from "../../result";
import type { QuorrelAdapter } from "../types";
import { ATLAS } from "../../measurements";
import { DEMO_OPERATOR_CCD, DEMO_OPERATOR_EVM, JOBS, OPERATOR_AGENTS, fakeHash, seedReports } from "./data";
import { delay, readScenario } from "./scenario";

// In-memory state for the session: issuing and revoking change what later screens show.
const reports = seedReports();
let evmConnected = false;
let ccdConnected = false;
let pendingAgent: EvmAgent | null = null;

const BADGE_FOR_NEW = "Rt4xHc8mQa2ZpVn6Wk3Ys";

function resolve(query: string): AgentReport | undefined {
  const q = query.trim();
  if (/^\d+$/.test(q)) return reports.get(Number(q));
  const lower = q.toLowerCase();
  for (const r of reports.values()) {
    if (r.agent.owner.toLowerCase() === lower) return r;
    if (r.concordium?.badge === q) return r;
  }
  return undefined;
}

/** A wallet prompt honours the reject, nowallet and wrongnet scenarios. */
async function walletPrompt(kind: "evm" | "ccd"): Promise<Result<true>> {
  await delay(700);
  const sim = readScenario();
  if (sim === "nowallet") {
    return fail("NO_WALLET", kind === "evm" ? "No Ethereum wallet found in this browser." : "Concordium Wallet for Web is not installed.");
  }
  if (sim === "reject") return fail("USER_REJECTED", "You declined the request in your wallet.");
  if (sim === "wrongnet" && kind === "evm") {
    return fail("WRONG_NETWORK", "Your wallet is on Ethereum mainnet. Switch it to Base Sepolia (chain 84532).");
  }
  return ok(true);
}

export const mockAdapter: QuorrelAdapter = {
  kind: "mock",

  async getReport(query) {
    await delay(500);
    if (readScenario() === "empty") return fail("NETWORK", "Could not reach Base Sepolia. Try again in a moment.");
    if (!query.trim()) return fail("INVALID_INPUT", "Enter an ERC-8004 agent id, an 0x address or a Concordium badge.");
    const r = resolve(query);
    return r ? ok(structuredClone(r)) : fail("NOT_FOUND", `No ERC-8004 agent matches "${query}" on Base Sepolia.`);
  },

  async getAtlas() {
    await delay(300);
    return ok(ATLAS);
  },

  async connectEvm() {
    const p = await walletPrompt("evm");
    if (!p.ok) return p;
    evmConnected = true;
    return ok({ address: DEMO_OPERATOR_EVM, network: "Base Sepolia" });
  },

  async connectConcordium() {
    const p = await walletPrompt("ccd");
    if (!p.ok) return p;
    ccdConnected = true;
    return ok({ address: DEMO_OPERATOR_CCD, network: "Concordium testnet" });
  },

  async listOwnedAgents(owner) {
    await delay(500);
    if (!evmConnected) return fail("NO_WALLET", "Connect the wallet that holds the agent key first.");
    if (readScenario() === "empty") return ok([]);
    return ok(OPERATOR_AGENTS.filter((a) => a.owner.toLowerCase() === owner.toLowerCase()));
  },

  async canonicalBytes(account, agent) {
    await delay(300);
    pendingAgent = agent;
    // Mirrors build_cis8_canonical_bytes: account, namespace, key type, key, scheme, genesis.
    const hex = fakeHash(`${account}:eip155:84532:${agent.owner}`) + fakeHash("genesis-4221332d").slice(0, 40);
    return ok({ hex, byteLength: hex.length / 2 });
  },

  async signWithAgentKey() {
    const p = await walletPrompt("evm");
    if (!p.ok) return p;
    return ok({ signature: fakeHash("sig", "0x") + "1b" });
  },

  async bindKey() {
    if (!ccdConnected) return fail("NO_WALLET", "Connect your Concordium wallet first.");
    const p = await walletPrompt("ccd");
    if (!p.ok) return p;
    await delay(1600); // finalization
    if (readScenario() === "revert") {
      return fail(
        "REVERTED",
        "The key registry rejected the binding (code -7102): the public key must be the full 65-byte key.",
        fakeHash("bind-revert"),
      );
    }
    return ok({ tx: fakeHash("bind") });
  },

  async registerOnConcordium(agent) {
    const p = await walletPrompt("ccd");
    if (!p.ok) return p;
    await delay(1600);
    return ok({ tx: fakeHash(`register-${agent.erc8004Id}`), badge: BADGE_FOR_NEW, tokenId: 1307 });
  },

  async trackIssue(badge, onProgress) {
    const steps: IssueProgress["step"][] = ["bound", "verified", "written"];
    const baseTx = fakeHash(`fb-${badge}`, "0x");
    for (const step of steps) {
      await delay(1300);
      onProgress({ step, done: true, tx: step === "written" ? baseTx : undefined });
    }
    const agent = pendingAgent ?? OPERATOR_AGENTS[0];
    reports.set(agent.erc8004Id, {
      status: "answerable",
      agent,
      concordium: {
        badge,
        tokenId: 1307,
        ownerAccount: DEMO_OPERATOR_CCD,
        bindTx: fakeHash("bind"),
        registerTx: fakeHash(`register-${agent.erc8004Id}`),
      },
      marks: {
        owner: { fleetSize: 1 },
        verifiedBy: { idpId: 3, name: "Digital Trust Solutions", short: "DTS" },
        traceable: { guardianIds: [1, 2, 3], threshold: 2 },
        validTo: { yearMonth: "2030-12" },
      },
      base: { feedbackTx: baseTx, feedbackIndex: 1, writtenAt: new Date().toISOString() },
      evidence: { uri: `https://quorrel.vercel.app/evidence/${agent.erc8004Id}.json`, sha256: fakeHash(`ev-${badge}`) },
      sample: true,
    });
    return ok({ baseTx });
  },

  async revoke(badge) {
    const p = await walletPrompt("ccd");
    if (!p.ok) return p;
    await delay(1800);
    for (const r of reports.values()) {
      if (r.concordium?.badge === badge) {
        r.status = "revoked";
        r.revocation = {
          reasons: ["agent revoked on Concordium"],
          concordiumTx: fakeHash(`rev-${badge}`),
          baseTx: fakeHash(`revfb-${badge}`, "0x"),
          at: new Date().toISOString(),
        };
        return ok({ concordiumTx: r.revocation.concordiumTx ?? "", baseTx: r.revocation.baseTx });
      }
    }
    return fail("NOT_FOUND", "No Quorrel mark exists for this badge.");
  },

  async listJobs() {
    await delay(300);
    return ok(JOBS);
  },

  async claimJob(jobId, erc8004Id) {
    const p = await walletPrompt("evm");
    if (!p.ok) return p;
    await delay(1200);
    const r = reports.get(erc8004Id);
    if (r?.status !== "answerable") {
      return fail(
        "REVERTED",
        "BountyBoard refused the claim: QuorrelGate found no answerable mark for this agent.",
        fakeHash(`claim-fail-${jobId}-${erc8004Id}`, "0x"),
      );
    }
    return ok({ tx: fakeHash(`claim-${jobId}-${erc8004Id}`, "0x") });
  },
};
