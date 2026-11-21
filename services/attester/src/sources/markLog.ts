import { Interface, JsonRpcProvider, id, zeroPadValue } from "ethers";
import type { FeedbackLog, RevokeLog } from "../state/recover.js";

const iface = new Interface([
  "event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "event FeedbackRevoked(uint256 indexed agentId, address indexed clientAddress, uint64 indexed feedbackIndex)",
]);
const NEW_FEEDBACK = id("NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)");
const REVOKED = id("FeedbackRevoked(uint256,address,uint64)");

interface RawLog {
  topics: string[];
  data: string;
  transactionHash: string;
  blockNumber: number;
  time?: string;
}

/**
 * Reads only our validator's events from the ERC-8004 Reputation Registry: the validator address is an indexed
 * topic, so strangers' feedback is never even fetched. The public RPC caps log queries at 200 blocks, so the
 * scan walks forward from the block where the validator first wrote (MARKS_FROM_BLOCK).
 */
export async function readOurMarks(
  rpcUrl: string,
  chainId: number,
  registry: string,
  validator: string,
  fromBlock: number,
  step = 200,
  concurrency = 4,
  /** Scan up to this block instead of the chain head (tests and backfills). */
  toBlock?: number,
): Promise<{ marks: FeedbackLog[]; revokes: RevokeLog[]; scannedTo: number }> {
  const provider = new JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
  const head = toBlock ?? (await provider.getBlockNumber());
  const client = zeroPadValue(validator, 32);
  const windows: [number, number][] = [];
  for (let b = fromBlock; b <= head; b += step) windows.push([b, Math.min(head, b + step - 1)]);

  const fetchWindow = async ([from, to]: [number, number]): Promise<RawLog[]> => {
    for (let attempt = 0; ; attempt++) {
      try {
        const logs = await provider.getLogs({ address: registry, fromBlock: from, toBlock: to, topics: [[NEW_FEEDBACK, REVOKED], null, client] });
        return logs.map((l) => ({ topics: [...l.topics], data: l.data, transactionHash: l.transactionHash, blockNumber: l.blockNumber }));
      } catch (e) {
        if (attempt >= 4) throw e;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  };
  // A few windows in flight at once; results are kept in block order regardless of completion order.
  const results: RawLog[][] = new Array(windows.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, windows.length) }, async () => {
      while (next < windows.length) {
        const i = next++;
        results[i] = await fetchWindow(windows[i]);
      }
    }),
  );
  const raw = results.flat();
  const times = new Map<number, string>();
  for (const l of raw) {
    if (!times.has(l.blockNumber)) {
      // Public RPCs prune old blocks (Base Sepolia: below 48,000,000); a missing time must not stop recovery.
      const blk = await provider.getBlock(l.blockNumber).catch(() => null);
      times.set(l.blockNumber, blk ? new Date(Number(blk.timestamp) * 1000).toISOString() : "");
    }
  }

  const marks: FeedbackLog[] = [];
  const revokes: RevokeLog[] = [];
  for (const l of raw) {
    const p = iface.parseLog({ topics: l.topics, data: l.data });
    if (!p) continue;
    const at = times.get(l.blockNumber)!;
    if (p.name === "NewFeedback") {
      marks.push({
        agentId: Number(p.args.agentId),
        index: p.args.feedbackIndex as bigint,
        value: p.args.value as bigint,
        decimals: Number(p.args.valueDecimals),
        tag1: p.args.tag1 as string,
        tag2: p.args.tag2 as string,
        feedbackURI: p.args.feedbackURI as string,
        feedbackHash: p.args.feedbackHash as string,
        txHash: l.transactionHash,
        at,
      });
    } else {
      revokes.push({ agentId: Number(p.args.agentId), index: p.args.feedbackIndex as bigint, txHash: l.transactionHash, at });
    }
  }
  return { marks, revokes, scannedTo: head };
}
