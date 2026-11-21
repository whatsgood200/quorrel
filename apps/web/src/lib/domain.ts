// Domain model shared by the UI and every adapter implementation.

export type ReportStatus = "answerable" | "revoked" | "not_answerable";

/** The four hallmarks Quorrel strikes on an agent. */
export interface Marks {
  owner: { fleetSize: number };
  verifiedBy: { idpId: number; name: string; short: string };
  traceable: { guardianIds: number[]; threshold: number };
  validTo: { yearMonth: string }; // "2030-12"
}

export interface EvmAgent {
  erc8004Id: number;
  name: string;
  description: string;
  owner: string;
  chainName: "Base Sepolia";
  chainId: number;
}

export interface ConcordiumSide {
  badge: string; // Base58Check token address
  tokenId: number;
  ownerAccount: string;
  /** Concordium transactions, when known (the attester's evidence pins the agent, not these). */
  bindTx?: string;
  registerTx?: string;
}

export interface BaseMark {
  feedbackTx: string;
  feedbackIndex: number;
  writtenAt: string; // ISO
}

export interface Revocation {
  /** Plain-language reasons the attester recorded, e.g. "agent revoked on Concordium". */
  reasons: string[];
  concordiumTx?: string;
  baseTx: string;
  at: string;
}

export interface AgentReport {
  status: ReportStatus;
  agent: EvmAgent;
  concordium?: ConcordiumSide;
  marks?: Marks;
  base?: BaseMark;
  revocation?: Revocation;
  evidence?: { uri: string; sha256: string };
  /** True when the data is seeded sample data, not read from a chain. */
  sample: boolean;
}

export interface AtlasStats {
  agents: number;
  owners: number;
  /** Agents whose on-chain record links a key on another chain (CIS-8 external_reference), read from chain state. */
  crossChainLinked: number;
  /** Of those, links to Ethereum-family (eip155) keys. */
  evmLinked: number;
  brokenBadgePct: number;
  /** ERC-8004 feedback entries we scanned on Base Sepolia, and how many of them come from Concordium. */
  erc8004FeedbackScanned: number;
  erc8004FeedbackFromConcordium: number;
  asOf: string; // ISO date
  network: "Concordium mainnet";
}

export interface WalletConnection {
  address: string;
  network: string;
}

/** Progress of a Quorrel mark from Concordium to Base. */
export type IssueStep = "bound" | "verified" | "written";
export interface IssueProgress {
  step: IssueStep;
  done: boolean;
  tx?: string;
}

export interface BountyJob {
  id: number;
  title: string;
  reward: string; // display string with unit
  requiresAnswerable: true;
}
