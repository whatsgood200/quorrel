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
