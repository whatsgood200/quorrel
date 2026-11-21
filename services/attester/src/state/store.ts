import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Evidence } from "../core/evidence.js";

/** What the attester has written on Base for one Concordium agent. Keyed by Concordium token id. */
export interface MarkRecord {
  tokenId: number;
  erc8004AgentId: number;
  boundKey: string;
  feedbackIndex: string; // bigint as string
  evidenceHash: string;
  txHash: string;
  markedAt: string;
}

/** A withdrawn mark, kept so a revoked agent can show when and why. */
export interface RevocationRecord {
  tokenId: number;
  erc8004AgentId: number;
  evidenceHash: string;
  markTx: string;
  revokeTx: string;
  reasons: string[];
  at: string;
}

export interface DayCounters {
  day: string; // YYYY-MM-DD UTC
  marksByOwner: Record<string, number>;
  spentWei: string; // bigint as string
}

export interface State {
  version: 1;
  marks: Record<string, MarkRecord>;
  evidence: Record<string, Evidence>; // by evidence hash, served at /evidence/<hash>.json
  day: DayCounters;
  history: RevocationRecord[]; // bounded, newest last
  seenEvents: string[]; // "txHash:eventIndex", bounded
  lastEventBlock: number;
  /** Last Base block whose events from our validator were read back by recovery. */
  marksScannedTo: number;
}

const empty = (): State => ({
  version: 1,
  marks: {},
  evidence: {},
  day: { day: "", marksByOwner: {}, spentWei: "0" },
  history: [],
  seenEvents: [],
  lastEventBlock: 0,
  marksScannedTo: 0,
});

/**
 * A single-process JSON store. Writes go to a temp file and are renamed into place, so a crash mid-write
 * never leaves a half-written state file.
 */
export class Store {
  state: State;

  constructor(private readonly path: string) {
    this.state = existsSync(path) ? { ...empty(), ...(JSON.parse(readFileSync(path, "utf8")) as Partial<State>) } : empty();
  }

  save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state));
    renameSync(tmp, this.path);
  }

  markFor(tokenId: number): MarkRecord | undefined {
    return this.state.marks[String(tokenId)];
  }

  /** The Concordium token currently holding a mark on this ERC-8004 agent, if any. */
  holderOf(erc8004AgentId: number): MarkRecord | undefined {
    return Object.values(this.state.marks).find((m) => m.erc8004AgentId === erc8004AgentId);
  }

  recordRevocation(r: RevocationRecord): void {
    this.state.history.push(r);
    if (this.state.history.length > 2000) this.state.history.splice(0, this.state.history.length - 2000);
  }

  /** The latest revocation of a mark on this ERC-8004 agent, if any. */
  lastRevocationOf(erc8004AgentId: number): RevocationRecord | undefined {
    for (let i = this.state.history.length - 1; i >= 0; i--) if (this.state.history[i].erc8004AgentId === erc8004AgentId) return this.state.history[i];
    return undefined;
  }

  rememberEvent(key: string): boolean {
    if (this.state.seenEvents.includes(key)) return false;
    this.state.seenEvents.push(key);
    if (this.state.seenEvents.length > 5000) this.state.seenEvents.splice(0, this.state.seenEvents.length - 5000);
    return true;
  }
}
