import { erc8004IdFromCard, MAX_CARD_BYTES } from "./core/card.js";
import type { Facts } from "./core/types.js";
import type { BaseReader } from "./sources/base.js";
import type { CredentialReader } from "./sources/credential.js";
import type { RegistryClient } from "./sources/registry.js";
import { FetchRefused, safeGet } from "./sources/safeFetch.js";

export interface Sources {
  registry: RegistryClient;
  credentials: CredentialReader;
  base: BaseReader;
  /** CAIP-10 of the ERC-8004 identity registry on Base, e.g. "eip155:84532:0x8004A818...". */
  identityRegistryCaip: string;
  validator: string;
}

/**
 * Collects every fact the decision needs for one Concordium agent. Network and RPC failures throw
 * (the caller retries later); untrusted-content failures (bad card) become facts so the decision can name them.
 */
export async function gather(tokenId: number, s: Sources): Promise<{ facts: Facts; hasActiveMark: boolean }> {
  const agent = await s.registry.agentOf(tokenId);
  const ref = agent.externalReference && agent.externalReference.kind === "Cis8"
    ? (agent.externalReference as { namespace: string; keyType: string; publicKeyHex: string })
    : null;

  const [keyOwner, card, credential, fleetSize] = await Promise.all([
    ref ? s.registry.ownerOfKey(ref) : Promise.resolve(null),
    readCard(agent.agentUri, s.identityRegistryCaip),
    s.credentials.read(agent.ownerAccount),
    s.registry.fleetSize(agent.ownerAccount),
  ]);

  const erc8004Id = "error" in card ? null : card.erc8004AgentId;
  const [baseOwner, mark] = erc8004Id === null
    ? [null, null]
    : await Promise.all([s.base.ownerOf(erc8004Id), s.base.activeMark(erc8004Id, s.validator)]);

  return { facts: { agent, keyOwner, card, baseOwner, credential, fleetSize }, hasActiveMark: mark !== null };
}

async function readCard(uri: string | null, registryCaip: string): Promise<Facts["card"]> {
  if (!uri) return { error: "agent has no card URI" };
  try {
    return erc8004IdFromCard(await safeGet(uri, MAX_CARD_BYTES), registryCaip);
  } catch (e) {
    if (e instanceof FetchRefused) return { error: e.message };
    return { error: `card fetch failed: ${(e as Error).message.slice(0, 120)}` };
  }
}
