import { AccountAddress } from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import type { Credential } from "../core/types.js";

/**
 * Reads the public parts of an account's identity credential straight from a Concordium node:
 * which identity provider issued it, which privacy guardians (anonymity revokers) hold disclosure shares,
 * the threshold, and the expiry. No attribute values are read or revealed.
 */
export class CredentialReader {
  private readonly client: ConcordiumGRPCNodeClient;
  private idpNames: Map<number, string> | null = null;

  constructor(host: string, port: number) {
    this.client = new ConcordiumGRPCNodeClient(host, port, credentials.createSsl(), { timeout: 15_000 });
  }

  private async idpName(id: number): Promise<string> {
    if (!this.idpNames) {
      const names = new Map<number, string>();
      for await (const ip of this.client.getIdentityProviders()) names.set(ip.ipIdentity, ip.ipDescription.name);
      this.idpNames = names;
    }
    return this.idpNames.get(id) ?? `identity provider ${id}`;
  }

  async read(account: string): Promise<Credential | null> {
    const info = await this.client.getAccountInfo(AccountAddress.fromBase58(account));
    // Credential index 0 is the one the account was opened with; it carries the account's identity.
    const first = info.accountCredentials[0];
    if (!first) return null;
    const v = (first.value as { contents?: unknown }).contents ?? first.value;
    const c = v as {
      ipIdentity?: number;
      arData?: Record<string, unknown>;
      revocationThreshold?: number;
      policy?: { validTo?: string };
    };
    if (typeof c.ipIdentity !== "number" || !c.arData || typeof c.revocationThreshold !== "number" || !c.policy?.validTo) {
      return null; // not a normal identity-backed credential; the decision treats this as unreadable
    }
    return {
      ipIdentity: c.ipIdentity,
      idpName: await this.idpName(c.ipIdentity),
      guardianIds: Object.keys(c.arData).map(Number).filter(Number.isInteger).sort((a, b) => a - b),
      threshold: c.revocationThreshold,
      validTo: String(c.policy.validTo),
    };
  }
}
