// Facts the attester gathers about one Concordium agent before deciding anything.
// Every field comes from chain state or a fetched, hash-checked card; nothing is trusted from event payloads.

export interface Cis8Key {
  namespace: string; // CAIP-2, e.g. "eip155:1"
  keyType: string; // "secp256k1-uncompressed" for EVM
  publicKeyHex: string;
}

export interface ConcordiumAgent {
  tokenId: number;
  badge: string; // Base58Check token address
  ownerAccount: string;
  agentUri: string | null;
  metadataHashHex: string | null;
  status: "Active" | "Revoked";
  externalReference: ({ kind: "Cis8" } & Cis8Key) | { kind: string } | null;
}

export interface Credential {
  ipIdentity: number;
  idpName: string;
  guardianIds: number[];
  threshold: number;
  validTo: string; // "YYYYMM" from the credential policy
}

export interface Facts {
  agent: ConcordiumAgent;
  /** Concordium account that owns the CIS-8 binding for the agent's key, from owner_of_key. */
  keyOwner: string | null;
  /** Result of fetching agent_uri: bytes hashed by us, plus the ERC-8004 registration we found in it. */
  card: { sha256: string; erc8004AgentId: number | null } | { error: string };
  /** ERC-8004 owner on Base of the agent id named in the card. */
  baseOwner: string | null;
  credential: Credential | null;
  fleetSize: number;
}

export type Decision =
  | { action: "mark"; evmAddress: string; erc8004AgentId: number }
  | { action: "revoke"; reasons: string[] }
  | { action: "none"; reasons: string[] };
