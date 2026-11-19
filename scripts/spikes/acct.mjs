import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import { AccountAddress } from "@concordium/web-sdk";
const c = new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl());
const ser = (o) => JSON.stringify(o, (k, v) => typeof v === "bigint" ? String(v) : v);
const info = await c.getAccountInfo(AccountAddress.fromBase58(process.argv[2]));
for (const [i, cr] of Object.entries(info.accountCredentials)) {
  const v = cr.value?.contents ?? cr.value;
  console.log("cred", i, "type", cr.value?.type, "keys:", Object.keys(v || {}).join(","));
  console.log("  ipIdentity:", v.ipIdentity, "| arThreshold:", v.arThreshold, "| ARs:", Object.keys(v.arData || {}).join(","), "| policy:", ser(v.policy).slice(0, 200));
}
const ips = []; for await (const ip of c.getIdentityProviders()) ips.push(ip);
const ars = []; for await (const ar of c.getAnonymityRevokers()) ars.push(ar);
console.log("IDPs:", ips.map(i => `${i.ipIdentity}=${i.ipDescription.name} (${i.ipDescription.url})`).join(" | "));
console.log("ARs:", ars.map(a => `${a.arIdentity}=${a.arDescription.name} (${a.arDescription.url})`).join(" | "));
