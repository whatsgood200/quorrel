import type { SmartContractParameters, WalletApi } from "@concordium/browser-wallet-api-helpers";
import {
  AccountTransactionType,
  CcdAmount,
  ConcordiumGRPCClient,
  ContractAddress,
  Energy,
  ReceiveName,
  TransactionHash,
  isRejectTransaction,
  isUpdateContractSummary,
  tokenAddressFromBase58,
  tokenAddressToBase58,
  type BlockItemSummaryInBlock,
} from "@concordium/web-sdk";
import { fail, ok, type Result } from "../result";
import { CIS_SCHEMAS } from "./cisSchemas";
import { TESTNET_GENESIS, type Built } from "./registryBuilders";

/** Finds Concordium Wallet for Web. Loaded lazily so server rendering never touches `window`. */
export async function detectWallet(): Promise<Result<WalletApi>> {
  try {
    const { detectConcordiumProvider } = await import("@concordium/browser-wallet-api-helpers");
    return ok(await detectConcordiumProvider(3000));
  } catch {
    return fail("NO_WALLET", "Concordium Wallet for Web is not installed in this browser. Add it from the Chrome Web Store and reload.");
  }
}

export function ccdWalletError(e: unknown, action: string): Result<never> {
  const msg = String((e as { message?: string })?.message ?? e);
  if (/not whitelisted|not connected|not allowlisted/i.test(msg)) {
    return fail(
      "NOT_CONNECTED",
      "This account is not connected to quorrel.vercel.app in Concordium Wallet. Open the wallet with this account selected, click Connect, then try again.",
    );
  }
  if (/another prompt|already open|pending/i.test(msg)) {
    return fail("WALLET_BUSY", "Concordium Wallet already has a request open. Open the wallet from the browser toolbar, approve or close that request, then try again.");
  }
  if (/reject|denied|cancel/i.test(msg)) return fail("USER_REJECTED", `You declined ${action} in Concordium Wallet.`);
  return fail("NETWORK", `Concordium Wallet could not complete ${action}: ${msg.slice(0, 160)}`);
}

export async function connect(w: WalletApi): Promise<Result<string>> {
  try {
    const accounts = await w.requestAccounts();
    const chain = await w.getSelectedChain();
    if (chain && chain.toLowerCase() !== TESTNET_GENESIS) {
      return fail("WRONG_NETWORK", "Concordium Wallet is on another network. Switch it to Testnet and connect again.");
    }
    if (!accounts?.length) return fail("NO_WALLET", "Concordium Wallet returned no account. Create or unlock a testnet account.");
    // Use only an account the user allowed for this site. The wallet's most recently selected account can be one the
    // site was never connected to, and every transaction from it is refused as "Site is not whitelisted".
    const selected = await w.getMostRecentlySelectedAccount();
    return ok(selected && accounts.includes(selected) ? selected : accounts[0]);
  } catch (e) {
    return ccdWalletError(e, "the connection");
  }
}

/**
 * Sends a checked builder transaction. The wallet serializes `parameter_json` with the contract's own schema
 * (shipped with the site, pinned by module reference), so the user approves readable parameters, not opaque hex.
 */
export async function sendBuilt(w: WalletApi, account: string, built: Built): Promise<Result<string>> {
  const contract = built.contract_address.index === CIS_SCHEMAS.cis8.index ? CIS_SCHEMAS.cis8 : CIS_SCHEMAS.cis8004;
  try {
    const hash = await w.sendTransaction(
      account,
      AccountTransactionType.Update,
      {
        amount: CcdAmount.zero(),
        address: ContractAddress.create(contract.index, 0),
        receiveName: ReceiveName.fromString(built.receive_name),
        maxContractExecutionEnergy: Energy.create(built.suggested_energy),
      },
      built.parameter_json as SmartContractParameters,
      contract.base64,
    );
    return ok(hash);
  } catch (e) {
    return ccdWalletError(e, "the transaction");
  }
}

/** Waits for finalization through the wallet's own node and fails on a rejected transaction. */
export async function waitFinalized(w: WalletApi, hash: string): Promise<Result<BlockItemSummaryInBlock>> {
  try {
    const client = new ConcordiumGRPCClient(w.grpcTransport);
    const final = await client.waitForTransactionFinalization(TransactionHash.fromHexString(hash), 180_000);
    const s = final.summary;
    if (!s) return fail("NETWORK", "The transaction finalized with an outcome this page cannot read. Check the explorer.", hash);
    if (isRejectTransaction(s)) {
      const reason = s.rejectReason as { tag?: string; rejectReason?: number };
      return fail("REVERTED", `Concordium rejected the transaction (${reason?.tag ?? "rejected"}${reason?.rejectReason !== undefined ? ` ${reason.rejectReason}` : ""}).`, hash);
    }
    if (!isUpdateContractSummary(s)) return fail("REVERTED", "The transaction finalized but was not a contract update.", hash);
    return ok(final);
  } catch (e) {
    return fail("NETWORK", `The transaction was sent but did not finalize: ${String((e as Error)?.message ?? e).slice(0, 120)}`, hash);
  }
}

/** The badge is the CIS-2 token address of the registry entry, Base58Check-encoded. */
export function badgeOf(tokenIdLeHex: string): string {
  return tokenAddressToBase58({ contract: ContractAddress.create(CIS_SCHEMAS.cis8004.index, 0), id: tokenIdLeHex });
}

/** The CIS-8004 token id inside a badge, or null when the badge is malformed or from another contract. */
export function tokenIdOfBadge(badge: string): number | null {
  try {
    const t = tokenAddressFromBase58(badge);
    if (Number(t.contract.index) !== CIS_SCHEMAS.cis8004.index || Number(t.contract.subindex) !== 0 || t.id.length !== 16) return null;
    const n = BigInt("0x" + (t.id.match(/../g) ?? []).reverse().join(""));
    return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;
  } catch {
    return null;
  }
}
