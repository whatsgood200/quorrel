import type { DayCounters } from "./store.js";

/**
 * Spending rules for the validator account (threat-model finding 3).
 * - At most `perOwnerDaily` new marks per Concordium owner per UTC day (one identity cannot farm marks).
 * - At most `dailyBudgetWei` of gas spent on new marks per UTC day.
 * - Issuance stops while the balance is below `revocationReserveWei`, so revocations can always be paid for.
 * Revocations are never capped: removing a mark must always be possible.
 */
export interface CapLimits {
  perOwnerDaily: number;
  dailyBudgetWei: bigint;
  revocationReserveWei: bigint;
}

export type CapVerdict = { ok: true } | { ok: false; reason: string };

export const today = (now: Date): string => now.toISOString().slice(0, 10);

/** Counters for `now`'s day, resetting when the day has changed. */
export function rollDay(c: DayCounters, now: Date): DayCounters {
  const d = today(now);
  return c.day === d ? c : { day: d, marksByOwner: {}, spentWei: "0" };
}

export function canIssue(
  c: DayCounters,
  owner: string,
  estimatedCostWei: bigint,
  balanceWei: bigint,
  limits: CapLimits,
): CapVerdict {
  if ((c.marksByOwner[owner] ?? 0) >= limits.perOwnerDaily) {
    return { ok: false, reason: `owner reached ${limits.perOwnerDaily} new marks today` };
  }
  if (BigInt(c.spentWei) + estimatedCostWei > limits.dailyBudgetWei) {
    return { ok: false, reason: "daily gas budget for new marks reached" };
  }
  if (balanceWei - estimatedCostWei < limits.revocationReserveWei) {
    return { ok: false, reason: "validator balance would fall below the revocation reserve" };
  }
  return { ok: true };
}

export function recordIssue(c: DayCounters, owner: string, costWei: bigint): DayCounters {
  return {
    ...c,
    marksByOwner: { ...c.marksByOwner, [owner]: (c.marksByOwner[owner] ?? 0) + 1 },
    spentWei: (BigInt(c.spentWei) + costWei).toString(),
  };
}
