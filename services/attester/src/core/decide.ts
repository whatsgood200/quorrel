import { evmAddressFromUncompressed, isEvmNamespace, sameAddress } from "./evm.js";
import type { Decision, Facts } from "./types.js";

/** "YYYYMM" of the given date in UTC. */
export const yearMonth = (d: Date): string => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/**
 * The whole trust rule in one pure function. A mark is written only when every check passes;
 * an existing mark is revoked when any check fails. Each failing check is named, for logs and evidence.
 */
export function decide(f: Facts, hasActiveMark: boolean, now: Date): Decision {
  const reasons: string[] = [];
  const a = f.agent;

  if (a.status !== "Active") reasons.push("agent revoked on Concordium");

  const ref = a.externalReference;
  let evmAddress: string | null = null;
  if (!ref || ref.kind !== "Cis8") {
    reasons.push("no CIS-8 key linked");
  } else {
    const key = ref as { kind: "Cis8"; namespace: string; keyType: string; publicKeyHex: string };
    if (!isEvmNamespace(key.namespace)) reasons.push(`linked key is not an EVM key (${key.namespace})`);
    else if (key.keyType !== "secp256k1-uncompressed") reasons.push(`unsupported key type ${key.keyType}`);
    else {
      evmAddress = evmAddressFromUncompressed(key.publicKeyHex);
      if (!evmAddress) reasons.push("malformed public key");
    }
  }

  // The binding must belong to the same Concordium account that owns the agent, so nobody can
  // reference a key someone else bound.
  if (ref && ref.kind === "Cis8") {
    if (f.keyOwner === null) reasons.push("key is not bound in CIS-8");
    else if (f.keyOwner !== a.ownerAccount) reasons.push("key is bound to a different Concordium account");
  }

  let erc8004AgentId: number | null = null;
  if ("error" in f.card) reasons.push(`agent card unusable: ${f.card.error}`);
  else {
    if (!a.metadataHashHex || f.card.sha256 !== a.metadataHashHex.toLowerCase()) reasons.push("agent card does not match its on-chain hash");
    if (f.card.erc8004AgentId === null) reasons.push("agent card names no single ERC-8004 agent on Base");
    else erc8004AgentId = f.card.erc8004AgentId;
  }

  // The key that proved itself on Concordium must own the ERC-8004 agent on Base right now.
  if (evmAddress && erc8004AgentId !== null && !sameAddress(f.baseOwner, evmAddress)) {
    reasons.push("bound key does not own the ERC-8004 agent on Base");
  }

  const c = f.credential;
  if (!c) reasons.push("owner credential unreadable");
  else {
    if (!/^[0-9]{6}$/.test(c.validTo) || c.validTo < yearMonth(now)) reasons.push("owner identity credential expired");
    if (c.guardianIds.length === 0 || c.threshold < 1 || c.threshold > c.guardianIds.length) reasons.push("no valid disclosure threshold");
  }

  if (reasons.length === 0 && evmAddress && erc8004AgentId !== null) {
    return hasActiveMark ? { action: "none", reasons: ["already marked"] } : { action: "mark", evmAddress, erc8004AgentId };
  }
  return hasActiveMark ? { action: "revoke", reasons } : { action: "none", reasons };
}
