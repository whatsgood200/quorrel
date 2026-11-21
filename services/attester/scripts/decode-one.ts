// Decodes one known real feedback event with readOurMarks. Usage: npx tsx scripts/decode-one.ts <block> <client>
import { readOurMarks } from "../src/sources/markLog.js";
const [block, client] = [Number(process.argv[2]), process.argv[3]];
const r = await readOurMarks("https://sepolia.base.org", 84532, "0x8004B663056A597Dffe9eCcC1965A193B7388713", client, block - 10, 200, 1, block + 10);
console.log(`found ${r.marks.length} mark(s), ${r.revokes.length} revoke(s) in blocks ${block - 10}..${r.scannedTo}`.slice(0, 120));
const m = r.marks.find((x) => x) ;
if (m) console.log(`agent ${m.agentId} | index ${m.index} | value ${m.value} | tag1 "${m.tag1}" | tag2 "${m.tag2.slice(0, 30)}" | uri ${m.feedbackURI.slice(0, 40)} | at ${m.at}`);
process.exit(0);
