// Scan every ERC-8004 NewFeedback log on Base Sepolia (via Blockscout) up to chain head, resumably,
// and count entries that mention Concordium in tag1, tag2, feedbackURI or endpoint.
// Usage: node bslogs.mjs [stateFile]   (re-run to resume; prints COMPLETE only when the chain head is reached)
import { Interface, id, JsonRpcProvider } from "ethers";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const iface = new Interface([
  "event NewFeedback(uint256 indexed agentId,address indexed clientAddress,uint64 feedbackIndex,int128 value,uint8 valueDecimals,string indexed indexedTag1,string tag1,string tag2,string endpoint,string feedbackURI,bytes32 feedbackHash)",
]);
const TOPIC = id("NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)");
const REGISTRY = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
const STATE = process.argv[2] ?? "bslogs-state.json";
const MENTION = /concordium|\bccd\b|cis-?8|quorrel/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const s = existsSync(STATE)
  ? JSON.parse(readFileSync(STATE, "utf8"))
  : { from: 0, seen: [], events: 0, clients: [], tags: {}, mentions: [] };
const seen = new Set(s.seen); // tx:logIndex, so re-reading an overlapping page never double counts
const clients = new Set(s.clients);
const head = await new JsonRpcProvider("https://sepolia.base.org").getBlockNumber();
const started = Date.now();

while (Date.now() - started < 8 * 60_000) {
  const url = `https://base-sepolia.blockscout.com/api?module=logs&action=getLogs&fromBlock=${s.from}&toBlock=${head}&address=${REGISTRY}&topic0=${TOPIC}`;
  let d;
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await fetch(url, { headers: { accept: "application/json" } });
    d = await r.json().catch(() => ({}));
    if (Array.isArray(d.result)) break;
    await sleep(2000 * (attempt + 1)); // rate limited: back off and retry the same page
  }
  if (!Array.isArray(d.result)) { console.log("giving up this run:", d.message); break; }
  const logs = d.result;
  let maxBlock = s.from;
  for (const l of logs) {
    const blk = parseInt(l.blockNumber, 16);
    maxBlock = Math.max(maxBlock, blk);
    const key = `${l.transactionHash}:${l.logIndex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const e = iface.parseLog({ topics: l.topics.filter(Boolean), data: l.data });
    s.events++;
    clients.add(e.args.clientAddress);
    s.tags[e.args.tag1] = (s.tags[e.args.tag1] ?? 0) + 1;
    const text = `${e.args.tag1} ${e.args.tag2} ${e.args.feedbackURI} ${e.args.endpoint}`;
    if (MENTION.test(text)) s.mentions.push({ agent: String(e.args.agentId), client: e.args.clientAddress, tag1: e.args.tag1, block: blk });
  }
  if (logs.length < 1000) { s.from = head + 1; break; } // last page: reached head
  // Restart from the last block seen (not +1): a page can end mid-block; the seen-set removes overlap.
  s.from = maxBlock === s.from ? maxBlock + 1 : maxBlock;
  s.seen = [...seen]; s.clients = [...clients];
  writeFileSync(STATE, JSON.stringify(s));
  await sleep(1200);
}
s.seen = [...seen]; s.clients = [...clients];
writeFileSync(STATE, JSON.stringify(s));
const top = Object.entries(s.tags).sort((a, b) => b[1] - a[1]).slice(0, 10);
console.log(`scanned to block ${Math.min(s.from, head)} of head ${head} | feedback entries ${s.events} | distinct writers ${clients.size}`);
console.log("mentions of Concordium:", s.mentions.length, JSON.stringify(s.mentions.slice(0, 5)));
console.log("top tag1:", JSON.stringify(top));
console.log(s.from > head ? "COMPLETE" : "INCOMPLETE: run again to resume");
