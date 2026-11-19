import type {
  AgentReport,
  AtlasStats,
  BountyJob,
  EvmAgent,
  IssueProgress,
  WalletConnection,
} from "../domain";
import type { Result } from "../result";

/**
 * Every chain, registry and backend action the UI performs.
 * Phase 2 ships the mock; Phase 4 swaps in the real implementation one function at a time.
 */
export interface QuorrelAdapter {
  kind: "mock" | "real";

  // Public reads (no wallet)
  getReport(query: string): Promise<Result<AgentReport>>;
  getAtlas(): Promise<Result<AtlasStats>>;

  // Wallets
  connectEvm(): Promise<Result<WalletConnection>>;
  connectConcordium(): Promise<Result<WalletConnection>>;

  // Operator flow
  listOwnedAgents(owner: string): Promise<Result<EvmAgent[]>>;
  canonicalBytes(concordiumAccount: string, agent: EvmAgent): Promise<Result<{ hex: string; byteLength: number }>>;
  signWithAgentKey(hex: string): Promise<Result<{ signature: string }>>;
  bindKey(signature: string): Promise<Result<{ tx: string }>>;
  registerOnConcordium(agent: EvmAgent): Promise<Result<{ tx: string; badge: string; tokenId: number }>>;
  /** Emits each step of the mark's journey to Base. */
  trackIssue(badge: string, onProgress: (p: IssueProgress) => void): Promise<Result<{ baseTx: string }>>;
  revoke(badge: string): Promise<Result<{ concordiumTx: string; baseTx: string }>>;

  // Demo bounty board on Base
  listJobs(): Promise<Result<BountyJob[]>>;
  claimJob(jobId: number, erc8004Id: number): Promise<Result<{ tx: string }>>;
}
