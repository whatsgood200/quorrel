import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

/**
 * The agent card Quorrel publishes for a Concordium registry entry that stands behind ERC-8004 agent `id` on Base
 * Sepolia. CIS-8004 stores the card's SHA-256, and the attester refuses a card whose bytes no longer match, so the
 * card is a pure function of the id: no names or text that could change, nothing a visitor can inject.
 */
export const IDENTITY_REGISTRY_CAIP = "eip155:84532:0x8004A818BFB912233c491871b3d84c89A494BD9e";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://quorrel.vercel.app").replace(/\/$/, "");

export const cardUrl = (id: number) => `${SITE_URL}/cards/base-sepolia/${id}.json`;

export function cardBytes(id: number): Uint8Array {
  if (!Number.isSafeInteger(id) || id < 0) throw new Error("ERC-8004 agent ids are non-negative integers");
  const card = {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: `ERC-8004 agent ${id} on Base Sepolia`,
    description: `Concordium Agent Registry entry for ERC-8004 agent ${id}. Its owner's key on Base is bound to a verified Concordium account through CIS-8. Check it at ${SITE_URL}/agents/${id}.`,
    registrations: [{ agentId: id, agentRegistry: IDENTITY_REGISTRY_CAIP }],
    supportedTrust: ["reputation"],
  };
  return utf8ToBytes(JSON.stringify(card));
}

export const cardSha256 = (id: number) => bytesToHex(sha256(cardBytes(id)));
