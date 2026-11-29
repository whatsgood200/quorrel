import { secp256k1 } from "@noble/curves/secp256k1";
import { z } from "zod";
import { fail, ok, type Result } from "../result";
import { CIS_SCHEMAS } from "./cisSchemas";

/**
 * Calls the hosted Agent Registry MCP server's transaction builders, then checks each answer before it reaches the
 * wallet. The builder is a third party: a wrong contract, entrypoint or parameter (another key, another card) is
 * refused here, so the wallet only ever shows the user the transaction they asked for.
 */
export const REGISTRY_MCP = "https://agent-registry-mcp.concordium.com/mcp";
export const TESTNET_GENESIS = "4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796";

export interface EvmKey {
  namespace: "eip155:84532";
  key_type: "secp256k1-uncompressed";
  /** 65 bytes, 04 prefix, hex without 0x. */
  public_key_hex: string;
}

export const evmKey = (publicKeyHex: string): EvmKey => ({
  namespace: "eip155:84532",
  key_type: "secp256k1-uncompressed",
  public_key_hex: publicKeyHex.replace(/^0x/, "").toLowerCase(),
});

const builtSchema = z.object({
  network: z.literal("testnet"),
  contract_address: z.object({ index: z.number().int(), subindex: z.number().int() }),
  receive_name: z.string().max(100),
  parameter_json: z.unknown(),
  parameter_hex: z.string().regex(/^[0-9a-f]*$/).max(8000),
  suggested_energy: z.number().int().positive().max(200_000),
  sender: z.string(),
});
export type Built = z.infer<typeof builtSchema>;

const canonicalSchema = z.object({
  network: z.literal("testnet"),
  byte_length: z.number().int().positive().max(2000),
  bytes_hex: z.string().regex(/^[0-9a-f]+$/),
  contract_address: z.object({ index: z.number().int(), subindex: z.number().int() }),
  genesis_hash: z.string(),
  prefix_utf8: z.string(),
});

type Fetcher = typeof fetch;

async function tool(name: string, args: Record<string, unknown>, f: Fetcher): Promise<Result<unknown>> {
  try {
    const res = await f(REGISTRY_MCP, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { network: "testnet", ...args } } }),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await res.json()) as { result?: { isError?: boolean; content?: { text?: string }[] }; error?: unknown };
    const text = j.result?.content?.[0]?.text;
    if (!text) return fail("NETWORK", "The Agent Registry builder returned no answer.");
    if (j.result?.isError) return fail("INVALID_INPUT", `The Agent Registry refused: ${text.slice(0, 200)}`);
    return ok(JSON.parse(text));
  } catch {
    return fail("NETWORK", "Could not reach the Concordium Agent Registry builder. Try again in a moment.");
  }
}

const bytesEq = (arr: unknown, hex: string) =>
  Array.isArray(arr) && arr.length * 2 === hex.length && arr.every((b, i) => b === parseInt(hex.slice(i * 2, i * 2 + 2), 16));

const sameKey = (k: unknown, want: EvmKey) => {
  const o = k as { namespace?: unknown; key_type?: unknown; public_key?: unknown };
  return o?.namespace === want.namespace && o?.key_type === want.key_type && bytesEq(o?.public_key, want.public_key_hex);
};

function checkTarget(b: Built, sender: string, contract: "cis8" | "cis8004", receiveName: string): string | null {
  if (b.sender !== sender) return "it is for a different Concordium account";
  if (b.contract_address.index !== CIS_SCHEMAS[contract].index || b.contract_address.subindex !== 0) return "it targets an unexpected contract";
  if (b.receive_name !== receiveName) return `it calls ${b.receive_name} instead of ${receiveName}`;
  return null;
}

const refuse = (why: string) => fail("INVALID_INPUT", `Quorrel refused the builder's transaction because ${why}.`);

export async function canonicalBytes(sender: string, key: EvmKey, f: Fetcher = fetch): Promise<Result<{ hex: string; byteLength: number }>> {
  const r = await tool("build_cis8_canonical_bytes", {
    concordium_account: sender, external_namespace: key.namespace, external_key_namespace: key.namespace,
    external_key_type: key.key_type, external_public_key_hex: key.public_key_hex, proof_scheme: "ethereum-personal-sign",
  }, f);
  if (!r.ok) return r;
  const p = canonicalSchema.safeParse(r.data);
  if (!p.success) return refuse("its canonical bytes are malformed");
  const c = p.data;
  if (c.genesis_hash !== TESTNET_GENESIS) return refuse("its bytes are for another Concordium network");
  if (c.contract_address.index !== CIS_SCHEMAS.cis8.index) return refuse("its bytes name an unexpected key registry");
  if (c.bytes_hex.length !== c.byte_length * 2) return refuse("its byte length does not match");
  if (!c.bytes_hex.includes(key.public_key_hex)) return refuse("its bytes do not contain your key");
  if (!c.prefix_utf8.startsWith("CIS-8/")) return refuse("its bytes carry an unknown domain prefix");
  return ok({ hex: c.bytes_hex, byteLength: c.byte_length });
}

async function build(name: string, args: Record<string, unknown>, f: Fetcher): Promise<Result<Built>> {
  const r = await tool(name, args, f);
  if (!r.ok) return r;
  const p = builtSchema.safeParse(r.data);
  return p.success ? ok(p.data) : refuse("its answer is malformed");
}

export async function buildCis8Register(sender: string, key: EvmKey, signature: string, f: Fetcher = fetch): Promise<Result<Built>> {
  const r = await build("build_cis8_register", { sender, external_key: key, proof: { scheme: "ethereum-personal-sign", signature_hex: signature.replace(/^0x/, "") } }, f);
  if (!r.ok) return r;
  const why = checkTarget(r.data, sender, "cis8", "CIS-8.registerExternalKey") ??
    (sameKey((r.data.parameter_json as { external_key?: unknown })?.external_key, key) ? null : "it binds a different key");
  return why ? refuse(why) : r;
}

export async function buildRegister(sender: string, key: EvmKey, cardUrl: string, cardSha256: string, f: Fetcher = fetch): Promise<Result<Built>> {
  const external_reference = { contract_address: { index: CIS_SCHEMAS.cis8.index, subindex: 0 }, kind: "Cis8", key };
  const r = await build("build_register", { sender, agent_uri: cardUrl, metadata_hash_hex: cardSha256, external_reference }, f);
  if (!r.ok) return r;
  const pj = r.data.parameter_json as { agent_uri?: { Some?: unknown[] }; metadata_hash?: { Some?: unknown[] }; external_reference?: { Some?: unknown[] } };
  const ext = pj?.external_reference?.Some?.[0] as { contract_address?: { index?: unknown; subindex?: unknown }; kind?: { Cis8?: unknown[] } } | undefined;
  const linksOurKey =
    ext?.contract_address?.index === CIS_SCHEMAS.cis8.index && ext?.contract_address?.subindex === 0 &&
    ext?.kind?.Cis8?.length === 1 && sameKey(ext.kind.Cis8[0], key);
  const why = checkTarget(r.data, sender, "cis8004", "CIS-8004.register") ??
    (pj?.agent_uri?.Some?.[0] !== cardUrl ? "it publishes a different card" : null) ??
    (!bytesEq(pj?.metadata_hash?.Some?.[0], cardSha256) ? "it records a different card hash" : null) ??
    (linksOurKey ? null : "it links a different key");
  return why ? refuse(why) : r;
}

/** CIS-8004 token ids are u64, little-endian hex in the parameter JSON. */
export const tokenIdHex = (id: number) => {
  const b = new Uint8Array(8);
  let n = BigInt(id);
  for (let i = 0; i < 8; i++, n >>= BigInt(8)) b[i] = Number(n & BigInt(255));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

const agentSchema = z.object({
  token_address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{10,40}$/),
  token_id_u64: z.number().int().nonnegative(),
  owner_account: z.string(),
  agent_uri: z.string().nullable(),
  status: z.string(),
});

/**
 * Finds the registry entry that links `key`, read from chain state. Accepted only when it belongs to `owner`,
 * is active and serves `expectedUri`, so a stale or foreign entry for the same key is never taken for ours.
 */
export async function findAgentByKey(owner: string, key: EvmKey, expectedUri: string, f: Fetcher = fetch): Promise<Result<{ tokenId: number; badge: string } | null>> {
  const r = await tool("agent_by_external_reference", {
    external_reference: { contract_address: { index: CIS_SCHEMAS.cis8.index, subindex: 0 }, kind: "Cis8", key },
  }, f);
  if (!r.ok) return r;
  if (r.data === null) return ok(null);
  const p = agentSchema.safeParse(r.data);
  if (!p.success) return refuse("its registry record is malformed");
  const a = p.data;
  if (a.owner_account !== owner || a.status !== "Active" || a.agent_uri !== expectedUri) return ok(null);
  return ok({ tokenId: a.token_id_u64, badge: a.token_address });
}

const bindingSchema = z.object({
  owner: z.string(),
  status: z.string(),
  external_key: z.object({ namespace: z.string(), key_type: z.string(), public_key_hex: z.string().regex(/^[0-9a-fA-F]+$/).max(200) }),
});

/**
 * The Concordium account with an active CIS-8 binding for `key`, or null. CIS-8 stores keys compressed, so the answer
 * counts only if it names the same curve point; an answer for another key or namespace is refused.
 */
export async function keyOwner(key: EvmKey, f: Fetcher = fetch): Promise<Result<string | null>> {
  const r = await tool("owner_of_key", { external_key: key }, f);
  if (!r.ok) return r;
  if (r.data === null) return ok(null);
  const p = bindingSchema.safeParse(r.data);
  if (!p.success) return refuse("its key-registry record is malformed");
  const b = p.data;
  if (b.external_key.namespace !== key.namespace) return refuse("it answered for another network");
  let same = false;
  try {
    same = secp256k1.ProjectivePoint.fromHex(b.external_key.public_key_hex).equals(secp256k1.ProjectivePoint.fromHex(key.public_key_hex));
  } catch {
    same = false;
  }
  if (!same) return refuse("it answered for a different key");
  return ok(b.status === "Active" ? b.owner : null);
}

export async function buildRevoke(sender: string, tokenId: number, reason: string, f: Fetcher = fetch): Promise<Result<Built>> {
  const r = await build("build_revoke", { sender, token_id: tokenId, reason }, f);
  if (!r.ok) return r;
  const why = checkTarget(r.data, sender, "cis8004", "CIS-8004.revoke") ??
    ((r.data.parameter_json as { token_id?: unknown })?.token_id !== tokenIdHex(tokenId) ? "it revokes a different agent" : null);
  return why ? refuse(why) : r;
}
