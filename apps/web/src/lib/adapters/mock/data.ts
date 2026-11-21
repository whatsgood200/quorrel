import type { AgentReport, AtlasStats, BountyJob, EvmAgent } from "../../domain";

// Deterministic fake hashes so screenshots stay stable. Never shown without the sample banner.
export function fakeHash(seed: string, prefix = ""): string {
  let h = 2166136261;
  let out = "";
  for (let i = 0; out.length < 64; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i;
    h = Math.imul(h, 16777619) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return prefix + out.slice(0, 64);
}

const DTS = { idpId: 3, name: "Digital Trust Solutions", short: "DTS" };
const FINREG = { idpId: 4, name: "Global FinReg", short: "GFR" };
const TRACE = { guardianIds: [1, 2, 3], threshold: 2 };

export const DEMO_OPERATOR_EVM = "0x7a3c91e04b5d2f68a19c0d4e8b62f3a5c1d09e47" as const;
export const DEMO_OPERATOR_CCD = "4F8kqLzRx2Vb9TmNwUe6JhD3sPaYcG7XoK1nBtQvM5iE2rHfWj";

function agent(erc8004Id: number, name: string, description: string, owner: `0x${string}`): EvmAgent {
  return { erc8004Id, name, description, owner, chainName: "Base Sepolia", chainId: 84532 };
}

export const OPERATOR_AGENTS: EvmAgent[] = [
  agent(4471, "Ledgerline", "Bookkeeping agent that reconciles invoices", DEMO_OPERATOR_EVM),
  agent(4472, "Parcelwise", "Shipping quote agent", DEMO_OPERATOR_EVM),
];

export function seedReports(): Map<number, AgentReport> {
  const m = new Map<number, AgentReport>();
  m.set(2288, {
    status: "answerable",
    agent: agent(2288, "Swarmline", "Market data relay, one of a large fleet", "0x51c0a7d38e2b94f6c1d05a7e93b82c4f60d1a3b9"),
    concordium: { badge: "Mf22soLh1NuZYFgBK8iSs", tokenId: 1288, ownerAccount: "3bo3GZpLcA5mNakdq8uBndAR2JMk2rxYVAryTa3eh1pUYryBNP", bindTx: fakeHash("swarm-bind"), registerTx: fakeHash("swarm-reg") },
    marks: { owner: { fleetSize: 214 }, verifiedBy: FINREG, traceable: TRACE, validTo: { yearMonth: "2028-03" } },
    base: { feedbackTx: fakeHash("swarm-fb", "0x"), feedbackIndex: 1, writtenAt: "2026-11-18T10:12:00Z" },
    evidence: { uri: "https://quorrel.vercel.app/evidence/2288.json", sha256: fakeHash("swarm-ev") },
    sample: true,
  });
  m.set(3920, {
    status: "revoked",
    agent: agent(3920, "Tallyhand", "Expense approval agent", "0x0d9e4b17c2a85f36e0b4d1c97a2e8f5b3c6d7a10"),
    concordium: { badge: "Kq7tWz3NvPb1HxRmYc9Ld", tokenId: 1290, ownerAccount: "3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8", bindTx: fakeHash("tally-bind"), registerTx: fakeHash("tally-reg") },
    marks: { owner: { fleetSize: 3 }, verifiedBy: DTS, traceable: TRACE, validTo: { yearMonth: "2029-07" } },
    base: { feedbackTx: fakeHash("tally-fb", "0x"), feedbackIndex: 1, writtenAt: "2026-11-12T08:40:00Z" },
    revocation: { reason: "owner_revoked", concordiumTx: fakeHash("tally-rev"), baseTx: fakeHash("tally-revfb", "0x"), at: "2026-11-17T16:05:00Z" },
    evidence: { uri: "https://quorrel.vercel.app/evidence/3920.json", sha256: fakeHash("tally-ev") },
    sample: true,
  });
  m.set(5102, {
    status: "not_answerable",
    agent: agent(5102, "Quillstream", "Copywriting agent registered on ERC-8004", "0x9b2f61c8d4e07a35b1c96e2d0f84a7c3b5e1d260"),
    sample: true,
  });
  for (const a of OPERATOR_AGENTS) m.set(a.erc8004Id, { status: "not_answerable", agent: a, sample: true });
  return m;
}

export const ATLAS: AtlasStats = {
  agents: 5176,
  owners: 114,
  crossChainLinked: 2464,
  evmLinked: 596,
  brokenBadgePct: 15,
  // First 10,000 entries (blocks up to 39,900,861); the full scan to chain head is pending (rate limited).
  erc8004FeedbackScanned: 10000,
  erc8004FeedbackFromConcordium: 0,
  asOf: "2026-11-21",
  network: "Concordium mainnet",
};

export const JOBS: BountyJob[] = [
  { id: 1, title: "Reconcile 40 supplier invoices for October", reward: "0.02 ETH (test)", requiresAnswerable: true },
  { id: 2, title: "Draft shipping quotes for 12 parcels", reward: "0.01 ETH (test)", requiresAnswerable: true },
];
