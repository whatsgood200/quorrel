import { afterEach, describe, expect, it, vi } from "vitest";
import { RegistryClient, RegistryError } from "../src/sources/registry.js";

const UNCOMPRESSED =
  "04bc4a00416970b4b13ca30d346660fc0ed8b1509592a46dc8efb8bbaefb2189c0b05e31c592276896f71324513ac647e568b82b6deff2fd3a8ca85e23bcf8a478";
const COMPRESSED = "02bc4a00416970b4b13ca30d346660fc0ed8b1509592a46dc8efb8bbaefb2189c0";
const OWNER = "3fNm7dtiVAdQHbgDZfHXZZH3SpU9WXq1dioy1Yt9nGBAL7Ua9s";
const KEY = { namespace: "eip155:84532", keyType: "secp256k1-uncompressed", publicKeyHex: UNCOMPRESSED };

/** Stubs fetch: MCP calls return `mcp(toolName)`, indexer calls return `indexer`. */
function stub(mcp: (tool: string) => unknown, indexer: unknown = { total: 0, agents: [] }) {
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    if (String(url).includes("indexer")) return new Response(JSON.stringify(indexer));
    const tool = JSON.parse(init?.body ?? "{}").params.name as string;
    const text = JSON.stringify(mcp(tool));
    return new Response(JSON.stringify({ result: { content: [{ text }] } }));
  });
}
afterEach(() => vi.unstubAllGlobals());

const binding = (over: Record<string, unknown> = {}) => ({
  owner: OWNER,
  status: "Active",
  external_key: { namespace: "eip155:84532", key_type: "secp256k1-compressed", public_key_hex: COMPRESSED },
  ...over,
});

describe("ownerOfKey", () => {
  it("accepts an active binding for the same point stored compressed", async () => {
    stub(() => binding());
    expect(await new RegistryClient("testnet").ownerOfKey(KEY)).toBe(OWNER);
  });
  it("attack: a revoked binding does not count", async () => {
    stub(() => binding({ status: "Revoked" }));
    expect(await new RegistryClient("testnet").ownerOfKey(KEY)).toBeNull();
  });
  it("attack: the server answering for a different key is refused", async () => {
    stub(() => binding({ external_key: { namespace: "eip155:84532", key_type: "secp256k1-compressed", public_key_hex: "03" + COMPRESSED.slice(2) } }));
    await expect(new RegistryClient("testnet").ownerOfKey(KEY)).rejects.toThrow(/different key/);
  });
  it("attack: the server answering for another namespace is refused", async () => {
    stub(() => binding({ external_key: { namespace: "eip155:1", key_type: "secp256k1-compressed", public_key_hex: COMPRESSED } }));
    await expect(new RegistryClient("testnet").ownerOfKey(KEY)).rejects.toThrow(/namespace/);
  });
  it("regression (testnet token 1517): a key linked already compressed matches its own compressed answer", async () => {
    stub(() => binding());
    const compressedKey = { namespace: "eip155:84532", keyType: "secp256k1-compressed", publicKeyHex: COMPRESSED.toUpperCase() };
    expect(await new RegistryClient("testnet").ownerOfKey(compressedKey)).toBe(OWNER);
  });
  it("attack: a compressed key still refuses an answer for a different point", async () => {
    stub(() => binding({ external_key: { namespace: "eip155:84532", key_type: "secp256k1-compressed", public_key_hex: "03" + COMPRESSED.slice(2) } }));
    const compressedKey = { namespace: "eip155:84532", keyType: "secp256k1-compressed", publicKeyHex: COMPRESSED };
    await expect(new RegistryClient("testnet").ownerOfKey(compressedKey)).rejects.toThrow(/different key/);
  });
  it("unbound key returns null", async () => {
    stub(() => null);
    expect(await new RegistryClient("testnet").ownerOfKey(KEY)).toBeNull();
  });
});

describe("fleetSize", () => {
  it("uses the indexer's true total when both sources agree", async () => {
    stub(() => ({ count: 5 }), { total: 5, agents: [{ owner_account: OWNER }] });
    expect(await new RegistryClient("testnet").fleetSize(OWNER)).toBe(5);
  });
  it("trusts the indexer above the MCP cap of 1,000", async () => {
    stub(() => ({ count: 1000 }), { total: 1430, agents: [{ owner_account: OWNER }] });
    expect(await new RegistryClient("testnet").fleetSize(OWNER)).toBe(1430);
  });
  it("refuses when the indexer ignored the owner filter", async () => {
    stub(() => ({ count: 5 }), { total: 1370, agents: [{ owner_account: "someone-else" }] });
    await expect(new RegistryClient("testnet").fleetSize(OWNER)).rejects.toThrow(RegistryError);
  });
  it("refuses when the sources disagree", async () => {
    stub(() => ({ count: 4 }), { total: 5, agents: [{ owner_account: OWNER }] });
    await expect(new RegistryClient("testnet").fleetSize(OWNER)).rejects.toThrow(/disagrees/);
  });
});
