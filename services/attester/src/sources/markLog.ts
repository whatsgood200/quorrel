import { Interface, JsonRpcProvider, id, zeroPadValue } from "ethers";
import type { FeedbackLog, RevokeLog } from "../state/recover.js";

const iface = new Interface([
  "event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "event FeedbackRevoked(uint256 indexed agentId, address indexed clientAddress, uint64 indexed feedbackIndex)",
]);
const NEW_FEEDBACK = id("NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)");
const REVOKED = id("FeedbackRevoked(uint256,address,uint64)");

export interface RawLog {
  topics: string[];
  data: string;
  transactionHash: string;
  blockNumber: number;
  /** Position inside the block, when the source gives it. */
  logIndex?: number;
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

  return { ...parseOurLogs(raw, times), scannedTo: head };
}

/** Turns raw ERC-8004 logs into our mark and revocation records, in the order given. */
export function parseOurLogs(raw: RawLog[], times: Map<number, string>): { marks: FeedbackLog[]; revokes: RevokeLog[] } {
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
  return { marks, revokes };
}

/**
 * The same read through Blockscout's log index: one request per event type covers the whole range, instead of a
 * 200-block window per RPC call, so a restart (Render's free plan sleeps when idle) recovers in seconds, not minutes.
 * Blockscout is a third party: reconcile and the report confirm every recovered mark against the chain before use,
 * and each mark's evidence must hash to its feedbackHash. Pages of 1,000 continue from the last block seen.
 */
export async function readOurMarksBlockscout(
  apiBase: string,
  registry: string,
  validator: string,
  fromBlock: number,
  fetchImpl: typeof fetch = fetch,
): Promise<{ marks: FeedbackLog[]; revokes: RevokeLog[]; scannedTo: number }> {
  const client = zeroPadValue(validator, 32);
  const raw: RawLog[] = [];
  const times = new Map<number, string>();
  let scannedTo = fromBlock - 1;
  for (const topic0 of [NEW_FEEDBACK, REVOKED]) {
    let from = fromBlock;
    for (let page = 0; page < 50; page++) {
      const url = `${apiBase.replace(/\/$/, "")}?module=logs&action=getLogs&fromBlock=${from}&toBlock=latest&address=${registry}&topic0=${topic0}&topic2=${client}&topic0_2_opr=and`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
      const j = (await res.json()) as { status?: string; message?: string; result?: unknown };
      // Blockscout answers status "0" with "No logs found" for an empty range; anything else non-OK is an error.
      if (j.status !== "1" && !/no logs found/i.test(String(j.message))) throw new Error(`blockscout: ${String(j.message).slice(0, 80)}`);
      const rows = Array.isArray(j.result) ? (j.result as { topics: string[]; data: string; transactionHash: string; blockNumber: string; timeStamp: string; logIndex?: string }[]) : [];
      for (const r of rows) {
        const blockNumber = Number.parseInt(r.blockNumber, 16);
        if (!Number.isSafeInteger(blockNumber) || !Array.isArray(r.topics) || typeof r.data !== "string") throw new Error("blockscout: malformed log");
        raw.push({ topics: r.topics.filter((t) => t !== null), data: r.data, transactionHash: r.transactionHash, blockNumber, logIndex: r.logIndex ? Number.parseInt(r.logIndex, 16) : 0 });
        times.set(blockNumber, new Date(Number.parseInt(r.timeStamp, 16) * 1000).toISOString());
        scannedTo = Math.max(scannedTo, blockNumber);
      }
      if (rows.length < 1000) break;
      from = Math.max(...rows.map((r) => Number.parseInt(r.blockNumber, 16)));
    }
  }
  // Keep chain order across the two event types, and drop duplicates from page overlaps.
  const seen = new Set<string>();
  const ordered = raw
    .sort((a, b) => a.blockNumber - b.blockNumber || (a.logIndex ?? 0) - (b.logIndex ?? 0))
    .filter((l) => {
      const k = `${l.transactionHash}:${l.topics.join()}:${l.data}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return { ...parseOurLogs(ordered, times), scannedTo };
}
