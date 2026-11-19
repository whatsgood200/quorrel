import { Wallet, SigningKey } from "ethers";
import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import { AccountAddress, ContractAddress, ReceiveName, Parameter, Energy, CcdAmount } from "@concordium/web-sdk";
const MCP = "https://agent-registry-mcp.concordium.com/mcp";
const tool = async (name, args) => { const j = await (await fetch(MCP, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) })).json(); const t = j.result.content[0].text; if (j.result.isError) throw new Error(t); return JSON.parse(t); };
const account = process.argv[2];
const pub = "04" + SigningKey.computePublicKey(Wallet.createRandom().signingKey.publicKey, false).slice(4);
const client = new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl());
const ser = (o) => JSON.stringify(o, (k, v) => typeof v === "bigint" ? String(v) : v);
for (const ext of [null, { contract_address: { index: 12801, subindex: 0 }, kind: "Cis8", key: { namespace: "eip155:84532", key_type: "secp256k1-uncompressed", public_key_hex: pub } }]) {
  try {
    const b = await tool("build_register", { network: "testnet", sender: account, agent_uri: "https://example.org/.well-known/agent-card.json", metadata_hash_hex: "00".repeat(32), external_reference: ext });
    const r = await client.invokeContract({ invoker: AccountAddress.fromBase58(account), contract: ContractAddress.create(BigInt(b.contract_address.index), 0n), method: ReceiveName.fromString(b.receive_name), parameter: Parameter.fromHexString(b.parameter_hex), energy: Energy.create(200000), amount: CcdAmount.zero() });
    console.log(ext ? "with Cis8 external_reference (unbound key):" : "plain register:", r.tag, r.tag === "success" ? r.usedEnergy.value : ser(r.reason).slice(0, 300), "| notes:", (b.notes || "").toString().slice(0, 300));
  } catch (e) { console.log("ERR", e.message.slice(0, 500)); }
}
