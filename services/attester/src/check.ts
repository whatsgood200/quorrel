// Read-only dry run: gathers facts for Concordium agents and prints what the attester would do. Writes nothing.
// Usage: npx tsx src/check.ts <tokenId> [tokenId...]
import { loadConfig } from "./config.js";
import { decide } from "./core/decide.js";
import { evmAddressFromUncompressed } from "./core/evm.js";
import { gather } from "./gather.js";
import { BaseReader } from "./sources/base.js";
import { CredentialReader } from "./sources/credential.js";
import { RegistryClient } from "./sources/registry.js";

const cfg = loadConfig();
const validator = process.env.VALIDATOR_ADDRESS ?? "0x0000000000000000000000000000000000000001";
const sources = {
  registry: new RegistryClient("testnet"),
  credentials: new CredentialReader(cfg.CONCORDIUM_GRPC_HOST, cfg.CONCORDIUM_GRPC_PORT),
  base: new BaseReader(cfg.BASE_RPC_URL, cfg.BASE_CHAIN_ID, cfg.ERC8004_IDENTITY, cfg.ERC8004_REPUTATION, cfg.FEEDBACK_TAG),
  identityRegistryCaip: `eip155:${cfg.BASE_CHAIN_ID}:${cfg.ERC8004_IDENTITY}`,
};

const ids = process.argv.slice(2).map(Number).filter(Number.isSafeInteger);
if (ids.length === 0) {
  console.error("usage: check <tokenId> [tokenId...]");
  process.exit(2);
}

for (const id of ids) {
  try {
    const facts = await gather(id, sources);
    const cardId = "error" in facts.card ? null : facts.card.erc8004AgentId;
    const hasActiveMark = cardId !== null && (await sources.base.activeMark(cardId, validator)) !== null;
    const ref = facts.agent.externalReference as { namespace?: string; publicKeyHex?: string } | null;
    const decision = decide(facts, hasActiveMark, new Date());
    console.log(JSON.stringify({
      token: id,
      badge: facts.agent.badge,
      status: facts.agent.status,
      link: ref?.namespace ?? null,
      linkedEvmAddress: ref?.publicKeyHex ? evmAddressFromUncompressed(ref.publicKeyHex) : null,
      keyBoundBySameOwner: facts.keyOwner === null ? null : facts.keyOwner === facts.agent.ownerAccount,
      card: "error" in facts.card ? `error: ${facts.card.error}` : { matchesHash: facts.card.sha256 === facts.agent.metadataHashHex, erc8004Id: facts.card.erc8004AgentId },
      baseOwner: facts.baseOwner,
      credential: facts.credential && { idp: facts.credential.idpName, guardians: facts.credential.guardianIds, threshold: facts.credential.threshold, validTo: facts.credential.validTo },
      fleetSize: facts.fleetSize,
      decision,
    }));
  } catch (e) {
    console.log(JSON.stringify({ token: id, error: (e as Error).message.slice(0, 200) }));
  }
}
process.exit(0);
