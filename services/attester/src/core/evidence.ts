import { z } from "zod";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";
import type { Facts } from "./types.js";

/**
 * The public evidence behind a mark. It holds no personal data: only which provider verified the owner,
 * which guardians hold the disclosure keys, the threshold, the credential expiry and the fleet size.
 * Keys are emitted in a fixed order so the hash is reproducible by anyone.
 */
export interface Evidence {
  schema: "quorrel/evidence/v1";
  network: { concordium: string; base: number };
  concordium: { cis8004: string; cis8: string; tokenId: number; badge: string; ownerAccount: string; cardSha256: string };
  base: { identityRegistry: string; erc8004AgentId: number; boundKey: string };
  marks: { fleetSize: number; idp: { id: number; name: string }; guardians: number[]; threshold: number; validTo: string };
  checkedAtBlock: { height: number; hash: string };
}

export function buildEvidence(
  f: Facts,
  ctx: { concordiumNetwork: string; cis8004: string; cis8: string; baseChainId: number; identityRegistry: string; block: { height: number; hash: string } },
  evmAddress: string,
  erc8004AgentId: number,
): Evidence {
  if (!f.credential || "error" in f.card) throw new Error("buildEvidence called on facts that failed verification");
  return {
    schema: "quorrel/evidence/v1",
    network: { concordium: ctx.concordiumNetwork, base: ctx.baseChainId },
    concordium: {
      cis8004: ctx.cis8004,
      cis8: ctx.cis8,
      tokenId: f.agent.tokenId,
      badge: f.agent.badge,
      ownerAccount: f.agent.ownerAccount,
      cardSha256: f.card.sha256,
    },
    base: { identityRegistry: ctx.identityRegistry.toLowerCase(), erc8004AgentId, boundKey: evmAddress.toLowerCase() },
    marks: {
      fleetSize: f.fleetSize,
      idp: { id: f.credential.ipIdentity, name: f.credential.idpName },
      guardians: [...f.credential.guardianIds].sort((x, y) => x - y),
      threshold: f.credential.threshold,
      validTo: f.credential.validTo,
    },
    checkedAtBlock: ctx.block,
  };
}

/** Canonical JSON (sorted keys, no whitespace) and its SHA-256, which goes into feedbackHash on Base. */
export function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function evidenceHash(e: Evidence): string {
  return "0x" + bytesToHex(sha256(new TextEncoder().encode(canonicalize(e))));
}

const DATA_URI_PREFIX = "data:application/json;base64,";
export const MAX_EVIDENCE_BYTES = 4096;

/**
 * The evidence travels inside the mark itself as the ERC-8004 feedbackURI, so it lives on Base permanently
 * and nobody has to trust our server to keep it. The bytes are the canonical JSON, so sha256(bytes) == feedbackHash.
 */
export function toDataUri(e: Evidence): string {
  const bytes = new TextEncoder().encode(canonicalize(e));
  if (bytes.length > MAX_EVIDENCE_BYTES) throw new Error(`evidence is ${bytes.length} bytes, over ${MAX_EVIDENCE_BYTES}`);
  return DATA_URI_PREFIX + Buffer.from(bytes).toString("base64");
}

const evidenceSchema = z.object({
  schema: z.literal("quorrel/evidence/v1"),
  network: z.object({ concordium: z.string().max(64), base: z.number().int() }),
  concordium: z.object({
    cis8004: z.string().max(32),
    cis8: z.string().max(32),
    tokenId: z.number().int().nonnegative(),
    badge: z.string().max(64),
    ownerAccount: z.string().max(64),
    cardSha256: z.string().max(80),
  }),
  base: z.object({ identityRegistry: z.string().max(64), erc8004AgentId: z.number().int().nonnegative(), boundKey: z.string().regex(/^0x[0-9a-f]{40}$/) }),
  marks: z.object({
    fleetSize: z.number().int().nonnegative(),
    idp: z.object({ id: z.number().int(), name: z.string().max(80) }),
    guardians: z.array(z.number().int()).max(20),
    threshold: z.number().int().positive(),
    validTo: z.string().regex(/^\d{6}$/),
  }),
  checkedAtBlock: z.object({ height: z.number().int().nonnegative(), hash: z.string().max(80) }),
});

/**
 * Reads evidence back from a feedbackURI and checks it against the feedbackHash written beside it.
 * Returns null for anything that is not exactly our canonical evidence: wrong prefix, oversized, bad JSON,
 * wrong shape, or bytes that do not hash to feedbackHash.
 */
export function fromDataUri(uri: string, feedbackHash: string): Evidence | null {
  if (!uri.startsWith(DATA_URI_PREFIX) || uri.length > DATA_URI_PREFIX.length + Math.ceil(MAX_EVIDENCE_BYTES / 3) * 4) return null;
  const bytes = Uint8Array.from(Buffer.from(uri.slice(DATA_URI_PREFIX.length), "base64"));
  if ("0x" + bytesToHex(sha256(bytes)) !== feedbackHash.toLowerCase()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  const r = evidenceSchema.safeParse(parsed);
  // Re-canonicalize: the stored bytes must already be canonical, or the hash would not be reproducible.
  return r.success && canonicalize(r.data) === new TextDecoder().decode(bytes) ? (r.data as Evidence) : null;
}
