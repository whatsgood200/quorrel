// Live smoke test: the public Base Sepolia RPC accepts our validator-topic filter in 200-block windows.
// Usage: npx tsx scripts/try-marklog.ts <validatorAddress> <blocksBack>
import { JsonRpcProvider } from "ethers";
import { readOurMarks } from "../src/sources/markLog.js";

const rpc = "https://sepolia.base.org";
const validator = process.argv[2] ?? "0x0000000000000000000000000000000000000001";
const back = Number(process.argv[3] ?? 600);
const head = await new JsonRpcProvider(rpc, 84532, { staticNetwork: true }).getBlockNumber();
const t0 = Date.now();
const r = await readOurMarks(rpc, 84532, "0x8004B663056A597Dffe9eCcC1965A193B7388713", validator, head - back);
console.log(`scanned ${back} blocks in ${Date.now() - t0} ms: ${r.marks.length} marks, ${r.revokes.length} revokes, to block ${r.scannedTo}`);
for (const m of r.marks.slice(0, 3)) console.log(" ", m.agentId, m.index.toString(), m.tag1, m.feedbackURI.slice(0, 40));
