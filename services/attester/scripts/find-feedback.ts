// Usage: npx tsx scripts/find-feedback.ts [startBlock]
// Finds a real NewFeedback event on Base Sepolia and re-reads it with readOurMarks (proves decoding).
import { JsonRpcProvider, id } from "ethers";
import { readOurMarks } from "../src/sources/markLog.js";

const rpc = "https://sepolia.base.org";
const REG = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
const topic = id("NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)");
const p = new JsonRpcProvider(rpc, 84532, { staticNetwork: true });
const head = Number(process.argv[2] ?? (await p.getBlockNumber()));
for (let to = head; to > head - 200 * 300; to -= 200) {
  const logs = await p.getLogs({ address: REG, fromBlock: to - 199, toBlock: to, topics: [topic] });
  if (logs.length) {
    const client = "0x" + logs[0].topics[2].slice(26);
    const r = await readOurMarks(rpc, 84532, REG, client, logs[0].blockNumber - 50);
    const m = r.marks[0];
    console.log(`real feedback by ${client} at block ${logs[0].blockNumber}; readOurMarks found ${r.marks.length} mark(s)`);
    if (m) console.log(`  agent ${m.agentId}, index ${m.index}, tag1 "${m.tag1}", value ${m.value}, uri ${m.feedbackURI.slice(0, 50)}, at ${m.at}`);
    process.exit(0);
  }
}
console.log("no feedback in the last 60,000 blocks");
