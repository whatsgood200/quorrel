import { isRejectTransaction, isUpdateContractSummary, type BlockItemStatus } from "@concordium/web-sdk";

/** What the site needs to know about one Concordium transaction it asked a wallet to send. */
export type TxStatus =
  | { status: "received" | "committed" }
  | { status: "finalized"; outcome: "success"; contractUpdate: boolean }
  | { status: "finalized"; outcome: "rejected"; reason: string };

/**
 * Turns the node's block item status into a plain answer. The browser cannot reach a Concordium node through the
 * wallet from our origin, so the site asks the attester, which already talks to the node over gRPC.
 */
export function toTxStatus(s: BlockItemStatus): TxStatus {
  if (s.status !== "finalized") return { status: s.status === "committed" ? "committed" : "received" };
  const summary = s.outcome.summary;
  if (!summary) return { status: "finalized", outcome: "rejected", reason: "outcome unreadable by this SDK version" };
  if (isRejectTransaction(summary)) {
    const r = summary.rejectReason as { tag?: string; rejectReason?: number };
    return { status: "finalized", outcome: "rejected", reason: `${r.tag ?? "rejected"}${r.rejectReason !== undefined ? ` ${r.rejectReason}` : ""}`.slice(0, 120) };
  }
  return { status: "finalized", outcome: "success", contractUpdate: isUpdateContractSummary(summary) };
}
