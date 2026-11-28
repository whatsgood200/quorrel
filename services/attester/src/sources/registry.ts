import { z } from "zod";
import { compressSecp256k1 } from "../core/evm.js";
import type { ConcordiumAgent } from "../core/types.js";

/**
 * Reads the Concordium Agent Registry through the hosted MCP server's on-chain views.
 * MCP output is third-party data: every response is schema-checked, and anything unexpected is an error,
 * never a default.
 */
const MCP_URL = "https://agent-registry-mcp.concordium.com/mcp";
const INDEXER_URL = "https://agent-registry-indexer.concordium.com";
const TIMEOUT_MS = 15_000;

const keySchema = z.object({ namespace: z.string(), key_type: z.string(), public_key_hex: z.string() });
const agentSchema = z.object({
  token_id_u64: z.number().int().nonnegative(),
  token_address: z.string().min(1),
  owner_account: z.string().min(1),
  agent_uri: z.string().nullable().optional(),
  metadata_hash_hex: z.string().regex(/^[0-9a-fA-F]{64}$/).nullable().optional(),
  status: z.enum(["Active", "Revoked"]),
  external_reference: z
    .object({ kind: z.string(), key: keySchema.optional().nullable() })
    .nullable()
    .optional(),
});

const bindingSchema = z.object({
  owner: z.string().min(1),
  status: z.string(),
  external_key: keySchema,
});

export class RegistryError extends Error {}

export class RegistryClient {
  constructor(
    private readonly network: "testnet" | "mainnet",
    private readonly url = MCP_URL,
    private readonly indexerUrl = INDEXER_URL,
  ) {}

  private async call(name: string, args: Record<string, unknown>): Promise<unknown> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { network: this.network, ...args } } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new RegistryError(`${name}: HTTP ${res.status}`);
    const body = (await res.json()) as { result?: { isError?: boolean; content?: { text?: string }[] }; error?: unknown };
    const text = body.result?.content?.[0]?.text;
    if (body.error || typeof text !== "string") throw new RegistryError(`${name}: malformed MCP response`);
    if (body.result?.isError) throw new RegistryError(`${name}: ${text.slice(0, 200)}`);
    try {
      return JSON.parse(text);
    } catch {
      // Some tools answer "null" or plain text; JSON.parse handles "null", anything else is unexpected.
      throw new RegistryError(`${name}: non-JSON result`);
    }
  }

  async agentOf(tokenId: number): Promise<ConcordiumAgent> {
    const parsed = agentSchema.safeParse(await this.call("agent_of", { token_id: tokenId }));
    if (!parsed.success) throw new RegistryError(`agent_of ${tokenId}: unexpected shape (${parsed.error.issues[0]?.path.join(".")})`);
    const a = parsed.data;
    if (a.token_id_u64 !== tokenId) throw new RegistryError(`agent_of ${tokenId}: answered for token ${a.token_id_u64}`);
    const ref = a.external_reference;
    return {
      tokenId,
      badge: a.token_address,
      ownerAccount: a.owner_account,
      agentUri: a.agent_uri ?? null,
      metadataHashHex: a.metadata_hash_hex?.toLowerCase() ?? null,
      status: a.status,
      externalReference: !ref
        ? null
        : ref.kind === "Cis8" && ref.key
          ? { kind: "Cis8", namespace: ref.key.namespace, keyType: ref.key.key_type, publicKeyHex: ref.key.public_key_hex.toLowerCase() }
          : { kind: ref.kind },
    };
  }

  /**
   * The Concordium account holding an **active** CIS-8 binding for this key, or null when unbound or revoked.
   * CIS-8 stores keys compressed, so the answer is accepted only if its key is the same curve point as ours
   * (we do not take the server's word that it matched).
   */
  async ownerOfKey(key: { namespace: string; keyType: string; publicKeyHex: string }): Promise<string | null> {
    const out = await this.call("owner_of_key", {
      external_key: { namespace: key.namespace, key_type: key.keyType, public_key_hex: key.publicKeyHex },
    });
    if (out === null) return null;
    const parsed = bindingSchema.safeParse(out);
    if (!parsed.success) throw new RegistryError(`owner_of_key: unexpected shape (${parsed.error.issues[0]?.path.join(".")})`);
    const b = parsed.data;
    if (b.status !== "Active") return null;
    if (b.external_key.namespace !== key.namespace) throw new RegistryError("owner_of_key: answered for another namespace");
    // Our key may itself be linked compressed (02/03 + x); only an uncompressed key needs compressing to compare.
    const ours = key.keyType === "secp256k1-compressed" ? key.publicKeyHex.toLowerCase().replace(/^0x/, "") : compressSecp256k1(key.publicKeyHex);
    const theirs = b.external_key.public_key_hex.toLowerCase();
    const same = b.external_key.key_type === "secp256k1-compressed" ? theirs === ours : theirs === key.publicKeyHex.toLowerCase();
    if (!same) throw new RegistryError("owner_of_key: answered for a different key");
    return b.owner;
  }

  /**
   * Number of agents the account owns (the "fleet size" mark). Published on Ethereum, so it must be exact.
   * - The MCP's `total` is capped by `limit` (max 1,000), so it cannot count large fleets.
   * - The indexer's `owner=` filter gives a true total; its `owner_account=` parameter is silently ignored,
   *   so we check that the returned record really belongs to this owner.
   * When the MCP list is not capped, both sources must agree, or we refuse.
   */
  async fleetSize(ownerAccount: string): Promise<number> {
    const url = `${this.indexerUrl}/agents?network=${this.network}&owner=${encodeURIComponent(ownerAccount)}&limit=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new RegistryError(`indexer: HTTP ${res.status}`);
    const idx = z
      .object({ total: z.number().int().nonnegative(), agents: z.array(z.object({ owner_account: z.string() }).passthrough()) })
      .safeParse(await res.json());
    if (!idx.success) throw new RegistryError("indexer /agents: unexpected shape");
    const { total, agents } = idx.data;
    if (total > 0 && agents[0]?.owner_account !== ownerAccount) throw new RegistryError("indexer ignored the owner filter");

    const mcp = z.object({ count: z.number().int().nonnegative() }).passthrough().safeParse(
      await this.call("agents_by_owner", { owner_account: ownerAccount, limit: 1000 }),
    );
    if (!mcp.success) throw new RegistryError("agents_by_owner: unexpected shape");
    if (mcp.data.count < 1000 && mcp.data.count !== total) {
      throw new RegistryError(`fleet size disagrees: chain view ${mcp.data.count}, indexer ${total}`);
    }
    return total;
  }
}
