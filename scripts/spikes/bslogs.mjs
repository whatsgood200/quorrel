// Page through ERC-8004 NewFeedback logs on Base Sepolia via Blockscout and look for Concordium-related marks.
import { Interface, id } from "ethers";
const iface = new Interface(["event NewFeedback(uint256 indexed agentId,address indexed clientAddress,uint64 feedbackIndex,int128 value,uint8 valueDecimals,string indexed indexedTag1,string tag1,string tag2,string endpoint,string feedbackURI,bytes32 feedbackHash)"]);
const T = id("NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)");
const A = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
let from = 0, n = 0; const tags = new Map(), clients = new Set(), hits = [];
for (let page = 0; page < 400; page++) {
  const url = `https://base-sepolia.blockscout.com/api?module=logs&action=getLogs&fromBlock=${from}&toBlock=latest&address=${A}&topic0=${T}`;
  const r = await fetch(url); const d = await r.json();
  const logs = Array.isArray(d.result) ? d.result : [];
  if (!logs.length) break;
  let last = from;
  for (const l of logs) {
    const blk = parseInt(l.blockNumber, 16); last = Math.max(last, blk);
    try {
      const e = iface.parseLog({ topics: l.topics.filter(Boolean), data: l.data }); n++;
      tags.set(e.args.tag1, (tags.get(e.args.tag1) || 0) + 1); clients.add(e.args.clientAddress);
      const s = `${e.args.tag1} ${e.args.tag2} ${e.args.feedbackURI} ${e.args.endpoint}`;
      if (/concordium|\bccd\b|cis-?8|quorrel|answerable|human/i.test(s)) hits.push({ agent: String(e.args.agentId), client: e.args.clientAddress, t1: e.args.tag1, t2: e.args.tag2.slice(0, 50), uri: e.args.feedbackURI.slice(0, 70), blk });
    } catch {}
  }
  if (logs.length < 1000) break;
  from = last + 1;
}
console.log("Base Sepolia ERC-8004 feedback events:", n, "| distinct clients:", clients.size);
console.log("top tag1:", JSON.stringify([...tags].sort((a, b) => b[1] - a[1]).slice(0, 15)));
console.log("concordium/human-related:", hits.length); for (const h of hits.slice(0, 15)) console.log(" ", JSON.stringify(h));
