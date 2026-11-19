// Spike: bind a fresh Ethereum key to a Concordium testnet account via CIS-8, dry-run only.
import { Wallet, SigningKey, getBytes } from "ethers";
import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import { AccountAddress, ContractAddress, ReceiveName, Parameter, Energy, CcdAmount } from "@concordium/web-sdk";

const MCP = "https://agent-registry-mcp.concordium.com/mcp";
async function tool(name, args) {
  const r = await fetch(MCP, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
  const t = j.result.content[0].text;
  if (j.result.isError) throw new Error(name + ": " + t);
  try { return JSON.parse(t); } catch { return t; }
}

const account = process.argv[2]; // any existing testnet account, used only as the dry-run invoker
const eth = Wallet.createRandom();
const pubUncompressed = SigningKey.computePublicKey(eth.signingKey.publicKey, false).slice(4); // drop 0x04
const key = { namespace: "eip155:84532", key_type: "secp256k1-uncompressed", public_key_hex: "04" + pubUncompressed };
const keyNo04 = { ...key, public_key_hex: pubUncompressed };

async function attempt(k) {
  const canon = await tool("build_cis8_canonical_bytes", { network: "testnet", concordium_account: account,
    external_namespace: k.namespace, external_key_namespace: k.namespace, external_key_type: k.key_type,
    external_public_key_hex: k.public_key_hex, proof_scheme: "ethereum-personal-sign" });
  const hex = canon.canonical_bytes_hex || canon.bytes_hex || canon.hex || canon;
  const sig = await eth.signMessage(getBytes("0x" + String(hex).replace(/^0x/, "")));
  const built = await tool("build_cis8_register", { network: "testnet", sender: account, external_key: k,
    proof: { scheme: "ethereum-personal-sign", signature_hex: sig.slice(2) } });
  return { canonKeys: Object.keys(canon), built };
}

const client = new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl());
async function dryRun(built) {
  const p = built.payload || built;
  const ca = p.address || p.contract_address || { index: 12801, subindex: 0 };
  const res = await client.invokeContract({
    invoker: AccountAddress.fromBase58(account),
    contract: ContractAddress.create(BigInt(ca.index), BigInt(ca.subindex ?? 0)),
    method: ReceiveName.fromString(p.receive_name || p.receiveName || "cis8.registerExternalKey"),
    parameter: Parameter.fromHexString(p.parameter_hex || p.message_hex || p.hex || built.hex),
    energy: Energy.create(100000), amount: CcdAmount.zero(),
  });
  return res.tag === "success" ? { tag: "success", usedEnergy: String(res.usedEnergy.value), events: res.events?.length }
                               : { tag: res.tag, reason: JSON.stringify(res.reason, (k, v) => typeof v === "bigint" ? String(v) : v) };
}

for (const [label, k] of [["with 04 prefix", key], ["no 04 prefix", keyNo04]]) {
  try {
    const { canonKeys, built } = await attempt(k);
    console.log("\n==", label, "canonical fields:", canonKeys.join(","));
    console.log("built keys:", Object.keys(built).join(","), JSON.stringify(built).slice(0, 500));
    console.log("dry run:", await dryRun(built));
  } catch (e) { console.log("\n==", label, "ERROR", e.message.slice(0, 600)); }
}
