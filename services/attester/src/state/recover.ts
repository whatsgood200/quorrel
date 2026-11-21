import { evidenceHash, fromDataUri } from "../core/evidence.js";
import type { Store } from "./store.js";

/** One NewFeedback event written by our validator, as read from Base. */
export interface FeedbackLog {
  agentId: number;
  index: bigint;
  value: bigint;
  decimals: number;
  tag1: string;
  tag2: string;
  feedbackURI: string;
  feedbackHash: string;
  txHash: string;
  at: string; // ISO block time
}

/** One FeedbackRevoked event by our validator. */
export interface RevokeLog {
  agentId: number;
  index: bigint;
  txHash: string;
  at: string;
}

const REASON_NOT_ON_CHAIN = "revoked (reason recorded only in the attester's log)";

/**
 * Rebuilds marks, evidence and revocation history from our own events on Base, so the chain is the source of
 * truth and the local file is only a cache. Mirrors QuorrelGate: per agent, only the latest mark counts.
 * Evidence is accepted only if it decodes from the data URI and hashes to the feedbackHash beside it, and if it
 * names the same agent and bound key as the mark. Existing local records are kept (they carry richer reasons).
 */
export function recoverFromLogs(store: Store, tag: string, marks: FeedbackLog[], revokes: RevokeLog[]): { marks: number; revoked: number } {
  const revoked = new Map(revokes.map((r) => [`${r.agentId}:${r.index}`, r]));
  const latest = new Map<number, FeedbackLog>();
  for (const m of marks) {
    const cur = latest.get(m.agentId);
    if (!cur || m.index > cur.index) latest.set(m.agentId, m);
  }

  let restoredMarks = 0;
  let restoredRevocations = 0;
  for (const m of latest.values()) {
    if (m.tag1 !== tag || m.value !== 100n || m.decimals !== 0) continue;
    const ev = fromDataUri(m.feedbackURI, m.feedbackHash);
    if (!ev || ev.base.erc8004AgentId !== m.agentId || ev.base.boundKey !== m.tag2.toLowerCase()) continue;
    const hash = evidenceHash(ev);
    store.state.evidence[hash] = ev;

    const rev = revoked.get(`${m.agentId}:${m.index}`);
    if (rev) {
      if (!store.state.history.some((h) => h.revokeTx === rev.txHash)) {
        store.recordRevocation({
          tokenId: ev.concordium.tokenId,
          erc8004AgentId: m.agentId,
          evidenceHash: hash,
          markTx: m.txHash,
          revokeTx: rev.txHash,
          reasons: [REASON_NOT_ON_CHAIN],
          at: rev.at,
        });
        restoredRevocations++;
      }
      continue;
    }
    const key = String(ev.concordium.tokenId);
    if (!store.state.marks[key]) {
      store.state.marks[key] = {
        tokenId: ev.concordium.tokenId,
        erc8004AgentId: m.agentId,
        boundKey: m.tag2.toLowerCase(),
        feedbackIndex: m.index.toString(),
        evidenceHash: hash,
        txHash: m.txHash,
        markedAt: m.at,
      };
      restoredMarks++;
    }
  }
  return { marks: restoredMarks, revoked: restoredRevocations };
}
