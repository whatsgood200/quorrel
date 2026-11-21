import { Contract, Interface, JsonRpcProvider, Wallet, type TransactionReceipt } from "ethers";

const REPUTATION_ABI = [
  "function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "function revokeFeedback(uint256 agentId, uint64 feedbackIndex)",
  "event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
];

export interface MarkWriter {
  readonly mode: "live" | "dry-run";
  readonly address: string;
  balanceWei(): Promise<bigint>;
  estimateMarkCostWei(agentId: number, boundKey: string, uri: string, hash: string): Promise<bigint>;
  mark(agentId: number, boundKey: string, uri: string, hash: string): Promise<{ txHash: string; feedbackIndex: bigint; costWei: bigint }>;
  revoke(agentId: number, feedbackIndex: bigint): Promise<{ txHash: string; costWei: bigint }>;
}

export class WriteFailed extends Error {}

/**
 * The only holder of the validator key. Every write waits for one confirmation and checks the receipt;
 * the feedback index is taken from our own NewFeedback event, never assumed.
 */
export class EthersWriter implements MarkWriter {
  readonly mode = "live" as const;
  readonly address: string;
  private readonly wallet: Wallet;
  private readonly reputation: Contract;
  private readonly iface = new Interface(REPUTATION_ABI);

  constructor(rpcUrl: string, chainId: number, reputation: string, privateKey: string, private readonly tag: string) {
    const provider = new JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
    this.wallet = new Wallet(privateKey, provider);
    this.address = this.wallet.address.toLowerCase();
    this.reputation = new Contract(reputation, REPUTATION_ABI, this.wallet);
  }

  balanceWei(): Promise<bigint> {
    return this.wallet.provider!.getBalance(this.wallet.address);
  }

  private async feePerGas(): Promise<bigint> {
    const fee = await this.wallet.provider!.getFeeData();
    return fee.maxFeePerGas ?? fee.gasPrice ?? 0n;
  }

  async estimateMarkCostWei(agentId: number, boundKey: string, uri: string, hash: string): Promise<bigint> {
    const gas = await this.reputation.giveFeedback.estimateGas(agentId, 100, 0, this.tag, boundKey, "", uri, hash);
    return gas * (await this.feePerGas());
  }

  async mark(agentId: number, boundKey: string, uri: string, hash: string) {
    const tx = await this.reputation.giveFeedback(agentId, 100, 0, this.tag, boundKey, "", uri, hash);
    const receipt = await this.confirmed(tx.wait(1));
    const ev = receipt.logs
      .map((l) => {
        try {
          return this.iface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((p) => p?.name === "NewFeedback" && (p.args.clientAddress as string).toLowerCase() === this.address);
    if (!ev) throw new WriteFailed(`no NewFeedback event from our validator in ${receipt.hash}`);
    return { txHash: receipt.hash, feedbackIndex: ev.args.feedbackIndex as bigint, costWei: receipt.gasUsed * receipt.gasPrice };
  }

  async revoke(agentId: number, feedbackIndex: bigint) {
    const tx = await this.reputation.revokeFeedback(agentId, feedbackIndex);
    const receipt = await this.confirmed(tx.wait(1));
    return { txHash: receipt.hash, costWei: receipt.gasUsed * receipt.gasPrice };
  }

  private async confirmed(p: Promise<TransactionReceipt | null>): Promise<TransactionReceipt> {
    const r = await p;
    if (!r || r.status !== 1) throw new WriteFailed(`transaction failed${r ? ` (${r.hash})` : ""}`);
    return r;
  }
}

/** Used when no validator key is configured: reports what it would do, writes nothing. */
export class DryRunWriter implements MarkWriter {
  readonly mode = "dry-run" as const;
  readonly address = "0x0000000000000000000000000000000000000000";
  balanceWei(): Promise<bigint> {
    return Promise.resolve(0n);
  }
  estimateMarkCostWei(): Promise<bigint> {
    return Promise.resolve(0n);
  }
  mark(): never {
    throw new WriteFailed("dry-run: no validator key configured");
  }
  revoke(): never {
    throw new WriteFailed("dry-run: no validator key configured");
  }
}
