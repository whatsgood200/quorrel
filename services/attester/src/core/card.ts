import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";

export const MAX_CARD_BYTES = 256 * 1024;

/**
 * Parses an agent card and returns the ERC-8004 agent id it claims on the given registry.
 * The card is attacker-controlled input: size-capped, strict JSON, and only an exact CAIP-10 match counts.
 * `registry` is "eip155:<chainId>:<identityRegistryAddress>".
 */
export function erc8004IdFromCard(bytes: Uint8Array, registry: string): { sha256: string; erc8004AgentId: number | null } | { error: string } {
  if (bytes.length === 0) return { error: "empty card" };
  if (bytes.length > MAX_CARD_BYTES) return { error: `card larger than ${MAX_CARD_BYTES} bytes` };
  const digest = bytesToHex(sha256(bytes));
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { error: "card is not valid UTF-8 JSON" };
  }
  const regs = (json as { registrations?: unknown }).registrations;
  if (!Array.isArray(regs)) return { sha256: digest, erc8004AgentId: null };

  const wanted = registry.toLowerCase();
  const matches = regs.filter(
    (r): r is { agentId: unknown; agentRegistry: string } =>
      typeof r === "object" && r !== null && typeof (r as { agentRegistry?: unknown }).agentRegistry === "string" &&
      (r as { agentRegistry: string }).agentRegistry.toLowerCase() === wanted,
  );
  // Ambiguity is refused: one card may name exactly one agent on our registry.
  if (matches.length !== 1) return { sha256: digest, erc8004AgentId: null };
  const id = matches[0].agentId;
  const n = typeof id === "number" ? id : typeof id === "string" && /^[0-9]{1,15}$/.test(id) ? Number(id) : NaN;
  return { sha256: digest, erc8004AgentId: Number.isSafeInteger(n) && n >= 0 ? n : null };
}
