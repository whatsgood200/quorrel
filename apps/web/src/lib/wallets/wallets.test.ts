import { ContractName, EntrypointName, serializeUpdateContractParameters } from "@concordium/web-sdk";
import { AbiCoder, Interface, Wallet, getBytes } from "ethers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as cardRoute } from "../../app/cards/base-sepolia/[file]/route";
import { describeClaimRevert } from "../adapters/real";
import { IDENTITY_REGISTRY_CAIP, cardBytes, cardSha256 } from "../card";
import fixtures from "./__fixtures__/builders.json";
import { decodeJob, readJobs } from "./base";
import { CIS_SCHEMAS } from "./cisSchemas";
import { badgeOf, tokenIdOfBadge } from "./concordium";
import { addressOfPublicKey, encodeUintCall, recoverPublicKey, selector } from "./evm";
import * as reg from "./registryBuilders";

const SENDER = "3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8";
const key = fixtures.key as reg.EvmKey;
const CARD = "https://quorrel.vercel.app/cards/base-sepolia/13.json";

/** A fetch stub that answers one MCP tool call with `body` (optionally altered). */
const mcp = (body: unknown) =>
  (async () => new Response(JSON.stringify({ result: { content: [{ text: JSON.stringify(body) }] } }))) as unknown as typeof fetch;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe("builder outputs serialize with the pinned on-chain schemas", () => {
  for (const name of ["cis8Register", "register", "revoke"] as const) {
    it(`${name}: parameter_json + schema gives exactly the builder's parameter_hex`, () => {
      const b = fixtures[name];
      const schema = b.contract_address.index === CIS_SCHEMAS.cis8.index ? CIS_SCHEMAS.cis8 : CIS_SCHEMAS.cis8004;
      const [c, e] = b.receive_name.split(".");
      const bytes = serializeUpdateContractParameters(ContractName.fromString(c), EntrypointName.fromString(e), b.parameter_json, Uint8Array.from(Buffer.from(schema.base64, "base64")).buffer);
      expect(Buffer.from(bytes.buffer).toString("hex")).toBe(b.parameter_hex);
    });
  }
});

describe("EVM key recovery", () => {
  it("recovers the public key and address ethers used to sign", async () => {
    const w = Wallet.createRandom();
    const msg = new TextEncoder().encode("hello quorrel");
    const pub = recoverPublicKey(msg, await w.signMessage(msg));
    expect("0x" + pub).toBe(w.signingKey.publicKey);
    expect(addressOfPublicKey(pub)).toBe(w.address.toLowerCase());
  });

  it("recovers the bound key from a real canonical-bytes signature", () => {
    expect(recoverPublicKey(getBytes("0x" + fixtures.canonical.bytes_hex), fixtures.signature)).toBe(key.public_key_hex);
  });

  it("rejects a truncated signature", () => {
    expect(() => recoverPublicKey(new Uint8Array([1]), "0x1234")).toThrow();
  });
});

describe("builder guards refuse anything but the requested transaction", () => {
  it("accepts the genuine canonical bytes", async () => {
    const r = await reg.canonicalBytes(SENDER, key, mcp(fixtures.canonical));
    expect(r.ok && r.data.byteLength).toBe(fixtures.canonical.byte_length);
  });

  it("refuses canonical bytes for another network or without our key", async () => {
    const other = { ...clone(fixtures.canonical), genesis_hash: "00".repeat(32) };
    expect((await reg.canonicalBytes(SENDER, key, mcp(other))).ok).toBe(false);
    const foreign = reg.evmKey("04" + "11".repeat(64));
    expect((await reg.canonicalBytes(SENDER, foreign, mcp(fixtures.canonical))).ok).toBe(false);
  });

  it("CIS-8 register: accepts the genuine payload, refuses another key, contract, entrypoint or sender", async () => {
    expect((await reg.buildCis8Register(SENDER, key, fixtures.signature, mcp(fixtures.cis8Register))).ok).toBe(true);
    const otherKey = clone(fixtures.cis8Register);
    otherKey.parameter_json.external_key.public_key[5] ^= 1;
    const otherContract = { ...clone(fixtures.cis8Register), contract_address: { index: 9999, subindex: 0 } };
    const otherEntry = { ...clone(fixtures.cis8Register), receive_name: "CIS-8.revokeExternalKey" };
    for (const bad of [otherKey, otherContract, otherEntry]) {
      const r = await reg.buildCis8Register(SENDER, key, fixtures.signature, mcp(bad));
      expect(r.ok ? "accepted" : r.error.code).toBe("INVALID_INPUT");
    }
    expect((await reg.buildCis8Register("4" + SENDER.slice(1), key, fixtures.signature, mcp(fixtures.cis8Register))).ok).toBe(false);
  });

  it("CIS-8004 register: refuses a different card, card hash or linked key", async () => {
    const sha = "ab".repeat(32);
    expect((await reg.buildRegister(SENDER, key, CARD, sha, mcp(fixtures.register))).ok).toBe(true);
    expect((await reg.buildRegister(SENDER, key, CARD.replace("13", "14"), sha, mcp(fixtures.register))).ok).toBe(false);
    expect((await reg.buildRegister(SENDER, key, CARD, "cd".repeat(32), mcp(fixtures.register))).ok).toBe(false);
    const otherKey = clone(fixtures.register);
    otherKey.parameter_json.external_reference.Some[0].kind.Cis8[0].public_key[9] ^= 1;
    expect((await reg.buildRegister(SENDER, key, CARD, sha, mcp(otherKey))).ok).toBe(false);
  });

  it("revoke: refuses a payload that revokes a different agent", async () => {
    expect((await reg.buildRevoke(SENDER, 1, "x", mcp(fixtures.revoke))).ok).toBe(true);
    expect((await reg.buildRevoke(SENDER, 2, "x", mcp(fixtures.revoke))).ok).toBe(false);
  });

  it("findAgentByKey ignores an entry owned by someone else or serving another card", async () => {
    const rec = { token_address: "JyP9TuVfyJhJganGq2W8d", token_id_u64: 1, owner_account: SENDER, agent_uri: CARD, status: "Active" };
    expect(await reg.findAgentByKey(SENDER, key, CARD, mcp(rec))).toEqual({ ok: true, data: { tokenId: 1, badge: rec.token_address } });
    expect(await reg.findAgentByKey(SENDER, key, CARD, mcp({ ...rec, owner_account: "x" }))).toEqual({ ok: true, data: null });
    expect(await reg.findAgentByKey(SENDER, key, CARD, mcp({ ...rec, status: "Revoked" }))).toEqual({ ok: true, data: null });
    expect(await reg.findAgentByKey(SENDER, key, CARD, mcp(null))).toEqual({ ok: true, data: null });
  });
});

describe("Concordium token ids and badges", () => {
  it("encodes u64 ids little-endian and matches a real badge (testnet token 1)", () => {
    expect(reg.tokenIdHex(1)).toBe("0100000000000000");
    expect(reg.tokenIdHex(258)).toBe("0201000000000000");
    expect(badgeOf(reg.tokenIdHex(1))).toBe("JyP9TuVfyJhJganGq2W8d");
  });

  it("reads the token id back from a badge and refuses malformed ones", () => {
    expect(tokenIdOfBadge("JyP9TuVfyJhJganGq2W8d")).toBe(1);
    expect(tokenIdOfBadge(badgeOf(reg.tokenIdHex(4242)))).toBe(4242);
    expect(tokenIdOfBadge("JyP9TuVfyJhJganGq2W8e")).toBeNull(); // checksum broken
    expect(tokenIdOfBadge("not a badge")).toBeNull();
  });
});

describe("Base ABI helpers agree with ethers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("encodes uint256 calls", () => {
    const iface = new Interface(["function claim(uint256,uint256)", "function ownerOf(uint256)"]);
    expect(encodeUintCall("claim(uint256,uint256)", [3, 13])).toBe(iface.encodeFunctionData("claim", [3, 13]));
    expect(encodeUintCall("ownerOf(uint256)", [BigInt(2) ** BigInt(70)])).toBe(iface.encodeFunctionData("ownerOf", [BigInt(2) ** BigInt(70)]));
  });

  it("decodes BountyBoard.job(uint256)", () => {
    const data = AbiCoder.defaultAbiCoder().encode(
      ["tuple(address,uint96,uint8,uint256,string)"],
      [["0x00000000000000000000000000000000000000aa", BigInt("20000000000000000"), 1, 13, "Reconcile 40 supplier invoices for October"]],
    );
    expect(decodeJob(0, data)).toEqual({
      id: 0, poster: "0x00000000000000000000000000000000000000aa", rewardWei: BigInt("20000000000000000"), status: "claimed", claimedBy: 13,
      title: "Reconcile 40 supplier invoices for October",
    });
  });

  it("reports a board address without code instead of hanging", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x" })));
    const r = await readJobs("0x0000000000000000000000000000000000000001");
    expect(r.ok ? "ok" : r.error.code).toBe("NOT_FOUND");
  });

  it("names the gate's refusal", () => {
    const data = selector("NotAnswerable(uint256)") + "0".repeat(63) + "d";
    expect(describeClaimRevert(data)).toBe("BountyBoard refused the claim: QuorrelGate found no answerable mark for this agent.");
    expect(describeClaimRevert("0xdeadbeef")).toBe("BountyBoard refused the claim: the contract reverted.");
  });
});

describe("agent card", () => {
  it("names exactly one agent on the Base Sepolia identity registry and has a stable hash", () => {
    const card = JSON.parse(new TextDecoder().decode(cardBytes(13)));
    expect(card.registrations).toEqual([{ agentId: 13, agentRegistry: IDENTITY_REGISTRY_CAIP }]);
    expect(cardSha256(13)).toBe(cardSha256(13));
    expect(cardSha256(13)).not.toBe(cardSha256(14));
  });

  it("is served byte for byte by the route, and bad paths are 404", async () => {
    const res = await cardRoute(new Request("https://x/"), { params: Promise.resolve({ file: "13.json" }) });
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(cardBytes(13));
    expect(res.headers.get("content-type")).toBe("application/json");
    for (const file of ["13", "-1.json", "1e3.json", "../13.json", "9999999999999999.json"]) {
      expect((await cardRoute(new Request("https://x/"), { params: Promise.resolve({ file }) })).status).toBe(404);
    }
  });
});

describe("wallet busy errors", () => {
  it("names a waiting prompt in either wallet instead of a network failure", async () => {
    const { ccdWalletError } = await import("./concordium");
    const { walletError } = await import("./evm");
    const c = ccdWalletError(new Error("Another prompt is already open"), "the connection");
    const m = walletError({ code: -32002, message: "Request of type 'wallet_requestPermissions' already pending" }, "the connection");
    expect(!c.ok && c.error.code).toBe("WALLET_BUSY");
    expect(!m.ok && m.error.code).toBe("WALLET_BUSY");
    const r = ccdWalletError(new Error("User rejected the request"), "the transaction");
    expect(!r.ok && r.error.code).toBe("USER_REJECTED");
  });
});

describe("Concordium connect uses only an account the site was allowed", () => {
  const TESTNET = "4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796";
  const fakeWallet = (allowed: string[], selected: string | undefined) =>
    ({
      requestAccounts: async () => allowed,
      getSelectedChain: async () => TESTNET,
      getMostRecentlySelectedAccount: async () => selected,
    }) as unknown as import("@concordium/browser-wallet-api-helpers").WalletApi;

  it("regression: a selected account the site was never connected to is not used", async () => {
    const { connect } = await import("./concordium");
    expect(await connect(fakeWallet(["4puoF"], "3RVKKrE"))).toEqual({ ok: true, data: "4puoF" });
  });
  it("uses the selected account when it is allowed", async () => {
    const { connect } = await import("./concordium");
    expect(await connect(fakeWallet(["4puoF", "3RVKKrE"], "3RVKKrE"))).toEqual({ ok: true, data: "3RVKKrE" });
  });
  it("names 'Site is not whitelisted' as an unconnected account", async () => {
    const { ccdWalletError } = await import("./concordium");
    const r = ccdWalletError(new Error("Site is not whitelisted"), "the transaction");
    expect(!r.ok && r.error.code).toBe("NOT_CONNECTED");
  });
});

describe("finality through the attester", () => {
  const H = "cd".repeat(32);
  const replies = (bodies: { status: number; body?: unknown }[]) => {
    let i = 0;
    return (async () => {
      const r = bodies[Math.min(i++, bodies.length - 1)];
      return new Response(JSON.stringify(r.body ?? { data: null, error: "x" }), { status: r.status });
    }) as unknown as typeof fetch;
  };
  const opts = (f: typeof fetch) => ({ fetch: f, intervalMs: 1, timeoutMs: 2_000 });

  it("keeps waiting through unknown, received and committed, then succeeds", async () => {
    const { waitFinalized } = await import("./finality");
    const f = replies([
      { status: 404 },
      { status: 200, body: { data: { status: "received" } } },
      { status: 200, body: { data: { status: "committed" } } },
      { status: 200, body: { data: { status: "finalized", outcome: "success", contractUpdate: true } } },
    ]);
    expect(await waitFinalized("https://att.example", H, opts(f))).toEqual({ ok: true, data: true });
  });
  it("reports a rejection with the reason and the hash", async () => {
    const { waitFinalized } = await import("./finality");
    const f = replies([{ status: 200, body: { data: { status: "finalized", outcome: "rejected", reason: "RejectedReceive -7206" } } }]);
    const r = await waitFinalized("https://att.example", H, opts(f));
    expect(r).toMatchObject({ ok: false, error: { code: "REVERTED", tx: H } });
    expect(!r.ok && r.error.message).toContain("-7206");
  });
  it("gives up after the timeout with the hash, never claiming success", async () => {
    const { waitFinalized } = await import("./finality");
    let t = 0;
    const r = await waitFinalized("https://att.example", H, { fetch: replies([{ status: 404 }]), intervalMs: 1, timeoutMs: 10, now: () => (t += 5) });
    expect(r).toMatchObject({ ok: false, error: { code: "NETWORK", tx: H } });
  });
  it("refuses a malformed hash without calling anything", async () => {
    const { waitFinalized } = await import("./finality");
    let calls = 0;
    const f = (async () => (calls++, new Response("{}"))) as unknown as typeof fetch;
    expect((await waitFinalized("https://att.example", "nothex", opts(f))).ok).toBe(false);
    expect(calls).toBe(0);
  });
});

describe("keyOwner (retry safety for the bind step)", () => {
  it("matches the registry's compressed form of our key, and ignores revoked bindings", async () => {
    const { secp256k1 } = await import("@noble/curves/secp256k1");
    const compressed = secp256k1.ProjectivePoint.fromHex(key.public_key_hex).toHex(true);
    const binding = (over: Record<string, unknown> = {}) => ({
      owner: SENDER, status: "Active",
      external_key: { namespace: "eip155:84532", key_type: "secp256k1-compressed", public_key_hex: compressed }, ...over,
    });
    expect(await reg.keyOwner(key, mcp(binding()))).toEqual({ ok: true, data: SENDER });
    expect(await reg.keyOwner(key, mcp(binding({ status: "Revoked" })))).toEqual({ ok: true, data: null });
    expect(await reg.keyOwner(key, mcp(null))).toEqual({ ok: true, data: null });
  });
  it("refuses an answer for another point or another network", async () => {
    const { secp256k1 } = await import("@noble/curves/secp256k1");
    const other = secp256k1.ProjectivePoint.fromHex(key.public_key_hex).double().toHex(true);
    const r1 = await reg.keyOwner(key, mcp({ owner: SENDER, status: "Active", external_key: { namespace: "eip155:84532", key_type: "secp256k1-compressed", public_key_hex: other } }));
    expect(r1.ok).toBe(false);
    const r2 = await reg.keyOwner(key, mcp({ owner: SENDER, status: "Active", external_key: { namespace: "eip155:1", key_type: "secp256k1-uncompressed", public_key_hex: key.public_key_hex } }));
    expect(r2.ok).toBe(false);
  });
});

describe("identity provider caption", () => {
  it("labels the testnet issuer as a test identity and never calls a provider regulated", async () => {
    const { verifiedByCaption } = await import("../../components/Plate");
    expect(verifiedByCaption("Concordium testnet IP")).toContain("test identity");
    expect(verifiedByCaption("Digital Trust Solutions TestNet")).not.toMatch(/regulated/i);
    expect(verifiedByCaption("Concordium testnet IP")).not.toMatch(/regulated/i);
  });
});
