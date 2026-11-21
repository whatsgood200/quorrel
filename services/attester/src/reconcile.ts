import { decide } from "./core/decide.js";
import { buildEvidence, evidenceHash, toDataUri } from "./core/evidence.js";
import { evmAddressFromUncompressed } from "./core/evm.js";
import type { Facts } from "./core/types.js";
import type { ActiveMark } from "./sources/base.js";
import type { MarkWriter } from "./sources/writer.js";
import { canIssue, recordIssue, rollDay, type CapLimits } from "./state/caps.js";
import type { Store } from "./state/store.js";

export interface ReconcileDeps {
  gatherFacts(tokenId: number): Promise<Facts>;
  activeMark(erc8004AgentId: number): Promise<ActiveMark | null>;
  blockRef(): Promise<{ height: number; hash: string }>;
  writer: MarkWriter;
  store: Store;
  limits: CapLimits;
  evidenceCtx: { concordiumNetwork: string; cis8004: string; cis8: string; baseChainId: number; identityRegistry: string };
  now(): Date;
}

export type Outcome =
  | { tokenId: number; action: "marked"; erc8004AgentId: number; txHash: string }
  | { tokenId: number; action: "revoked"; erc8004AgentId: number; txHash: string; reasons: string[] }
  | { tokenId: number; action: "would-mark" | "would-revoke"; erc8004AgentId: number; reasons: string[] }
  | { tokenId: number; action: "refused" | "unchanged"; reasons: string[] }
  | { tokenId: number; action: "error"; reasons: string[] };

/** Brings Base in line with Concordium for one agent. Safe to call any number of times. */
export async function reconcile(tokenId: number, d: ReconcileDeps): Promise<Outcome> {
  let facts: Facts;
  try {
    facts = await d.gatherFacts(tokenId);
  } catch (e) {
    // Reads failed: change nothing, try again next round (threat-model finding 6 covers the delay).
    return { tokenId, action: "error", reasons: [(e as Error).message.slice(0, 200)] };
  }

  // Which mark do we hold for this token? Our record, confirmed against Base. If the record is gone
  // (lost state), adopt a live mark found on the agent the card names, so it can still be revoked.
  let held = d.store.markFor(tokenId);
  let live: ActiveMark | null = held ? await d.activeMark(held.erc8004AgentId) : null;
  if (held && !live) {
    delete d.store.state.marks[String(tokenId)]; // withdrawn on Base by other means; forget it
    held = undefined;
  }
  const cardAgentId = "error" in facts.card ? null : facts.card.erc8004AgentId;
  if (!held && cardAgentId !== null) {
    const found = await d.activeMark(cardAgentId);
    if (found && !d.store.holderOf(cardAgentId)) {
      live = found;
      held = { tokenId, erc8004AgentId: cardAgentId, boundKey: found.boundKey, feedbackIndex: found.index.toString(), evidenceHash: "", txHash: "", markedAt: "" };
    }
  }

  const decision = decide(facts, live !== null, d.now());
  const ref = facts.agent.externalReference as { publicKeyHex?: string } | null;
  const currentKey = ref?.publicKeyHex ? evmAddressFromUncompressed(ref.publicKeyHex) : null;

  // A held mark must still describe this agent exactly; otherwise it is withdrawn.
  const drift: string[] = [];
  if (held && live) {
    if (cardAgentId !== null && cardAgentId !== held.erc8004AgentId) drift.push("card now names a different ERC-8004 agent");
    if (currentKey && currentKey !== held.boundKey) drift.push("bound key changed");
  }

  if (held && live && (decision.action === "revoke" || drift.length > 0)) {
    const reasons = decision.action === "revoke" ? [...decision.reasons, ...drift] : drift;
    if (d.writer.mode === "dry-run") return { tokenId, action: "would-revoke", erc8004AgentId: held.erc8004AgentId, reasons };
    const r = await d.writer.revoke(held.erc8004AgentId, live.index);
    delete d.store.state.marks[String(tokenId)];
    d.store.recordRevocation({
      tokenId,
      erc8004AgentId: held.erc8004AgentId,
      evidenceHash: held.evidenceHash,
      markTx: held.txHash,
      revokeTx: r.txHash,
      reasons,
      at: d.now().toISOString(),
    });
    d.store.save();
    return { tokenId, action: "revoked", erc8004AgentId: held.erc8004AgentId, txHash: r.txHash, reasons };
  }

  if (decision.action !== "mark") {
    return { tokenId, action: decision.action === "none" && live ? "unchanged" : "refused", reasons: decision.reasons };
  }

  // Issue a new mark.
  const { evmAddress, erc8004AgentId } = decision;
  const other = d.store.holderOf(erc8004AgentId);
  if (other && other.tokenId !== tokenId) {
    return { tokenId, action: "refused", reasons: [`ERC-8004 agent ${erc8004AgentId} is already marked for Concordium agent ${other.tokenId}`] };
  }

  const evidence = buildEvidence(facts, { ...d.evidenceCtx, block: await d.blockRef() }, evmAddress, erc8004AgentId);
  const hash = evidenceHash(evidence);
  // The evidence rides inside the mark as a data URI: permanent on Base, verifiable without our server.
  const uri = toDataUri(evidence);

  if (d.writer.mode === "dry-run") return { tokenId, action: "would-mark", erc8004AgentId, reasons: [] };

  const day = rollDay(d.store.state.day, d.now());
  const [cost, balance] = await Promise.all([d.writer.estimateMarkCostWei(erc8004AgentId, evmAddress, uri, hash), d.writer.balanceWei()]);
  const cap = canIssue(day, facts.agent.ownerAccount, cost, balance, d.limits);
  if (!cap.ok) return { tokenId, action: "refused", reasons: [cap.reason] };

  // Keep a local copy for the API; the authoritative copy is the one written on Base.
  d.store.state.evidence[hash] = evidence;
  d.store.save();
  const w = await d.writer.mark(erc8004AgentId, evmAddress, uri, hash);
  d.store.state.day = recordIssue(day, facts.agent.ownerAccount, w.costWei);
  d.store.state.marks[String(tokenId)] = {
    tokenId,
    erc8004AgentId,
    boundKey: evmAddress,
    feedbackIndex: w.feedbackIndex.toString(),
    evidenceHash: hash,
    txHash: w.txHash,
    markedAt: d.now().toISOString(),
  };
  d.store.save();
  return { tokenId, action: "marked", erc8004AgentId, txHash: w.txHash };
}
