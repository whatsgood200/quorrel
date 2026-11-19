import { JsonRpcProvider, Contract, Wallet, ZeroHash } from "ethers";
const p = new JsonRpcProvider("https://sepolia.base.org");
const REP = "0x8004B663056A597Dffe9eCcC1965A193B7388713", ID = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const rep = new Contract(REP, ["function giveFeedback(uint256,int128,uint8,string,string,string,string,bytes32)","function getVersion() view returns (string)","function getIdentityRegistry() view returns (address)"], p);
const id = new Contract(ID, ["function ownerOf(uint256) view returns (address)","function getVersion() view returns (string)"], p);
console.log("rep version", await rep.getVersion(), "identity", await rep.getIdentityRegistry(), "id version", await id.getVersion().catch(e=>"n/a"));
const owner = await id.ownerOf(1); console.log("agent 1 owner", owner);
const stranger = Wallet.createRandom().address;
const args = [1n, 100n, 0, "quorrel/answerable", "ccd-testnet", "", "https://example.org/e.json", ZeroHash];
for (const [who, from] of [["stranger", stranger], ["owner", owner]]) {
  try { await rep.giveFeedback.staticCall(...args, { from }); console.log(who, "-> would SUCCEED"); }
  catch (e) { console.log(who, "-> reverts:", e.reason || e.shortMessage); }
}
try { await rep.giveFeedback.staticCall(999999999n, ...args.slice(1), { from: stranger }); console.log("missing agent -> succeeds?!"); } catch (e) { console.log("missing agent -> reverts:", e.reason || e.shortMessage); }
