import { Contract, JsonRpcProvider } from "ethers";

const IDENTITY_ABI = ["function ownerOf(uint256) view returns (address)", "function tokenURI(uint256) view returns (string)"];
const REPUTATION_ABI = [
  "function getLastIndex(uint256 agentId, address clientAddress) view returns (uint64)",
  "function readFeedback(uint256 agentId, address clientAddress, uint64 feedbackIndex) view returns (int128 value, uint8 valueDecimals, string tag1, string tag2, bool isRevoked)",
];

export interface ActiveMark {
  index: bigint;
  boundKey: string;
}

/** Read-only view of ERC-8004 on Base. Writes live in the writer, which alone holds the validator key. */
export class BaseReader {
  private readonly identity: Contract;
  private readonly reputation: Contract;

  constructor(rpcUrl: string, chainId: number, identity: string, reputation: string, private readonly tag: string) {
    const provider = new JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
    this.identity = new Contract(identity, IDENTITY_ABI, provider);
    this.reputation = new Contract(reputation, REPUTATION_ABI, provider);
  }

  /** Owner of an ERC-8004 agent, or null if it does not exist (ownerOf reverts). Other RPC errors propagate. */
  async ownerOf(agentId: number): Promise<string | null> {
    try {
      return ((await this.identity.ownerOf(agentId)) as string).toLowerCase();
    } catch (e) {
      if ((e as { code?: string }).code === "CALL_EXCEPTION") return null;
      throw e;
    }
  }

  /** The ERC-8004 registration file URI of an agent (attacker-controlled content; fetch it with safeGet). */
  async tokenURI(agentId: number): Promise<string | null> {
    try {
      return (await this.identity.tokenURI(agentId)) as string;
    } catch (e) {
      if ((e as { code?: string }).code === "CALL_EXCEPTION") return null;
      throw e;
    }
  }

  /** The validator's latest mark on this agent if it is live (same rules as QuorrelGate, minus the owner check). */
  async activeMark(agentId: number, validator: string): Promise<ActiveMark | null> {
    const index = (await this.reputation.getLastIndex(agentId, validator)) as bigint;
    if (index === 0n) return null;
    const [value, decimals, tag1, tag2, revoked] = (await this.reputation.readFeedback(agentId, validator, index)) as [
      bigint, bigint, string, string, boolean,
    ];
    if (revoked || value !== 100n || decimals !== 0n || tag1 !== this.tag || !/^0x[0-9a-fA-F]{40}$/.test(tag2)) return null;
    return { index, boundKey: tag2.toLowerCase() };
  }
}
