import {
  AccountAddress,
  CcdAmount,
  ContractAddress,
  ContractName,
  Energy,
  EntrypointName,
  getEmbeddedModuleSchema,
  isRejectTransaction,
  Parameter,
  ReceiveName,
  Transaction,
  TransactionHash,
  buildBasicAccountSigner,
  serializeUpdateContractParameters,
  type SmartContractTypeValues,
} from "@concordium/web-sdk";
import type { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";

/** Testnet CIS-8004 instance and the module it must run, pinned 22 Nov 2026. */
export const CIS8004 = { index: 12802n, moduleRef: "0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb" };
export const CIS8 = { index: 12801 };

export interface EvmKeyRef {
  namespace: string;
  keyType: string;
  /** 65 bytes, 04 prefix, hex without 0x. */
  publicKeyHex: string;
}

/** u64 token ids are little-endian hex in the schema's JSON form. */
export function tokenIdHex(id: number): string {
  let n = BigInt(id);
  let out = "";
  for (let i = 0; i < 8; i++, n >>= 8n) out += Number(n & 0xffn).toString(16).padStart(2, "0");
  return out;
}

/** Parameter JSON for CIS-8004.setExternalReference: link a CIS-8 key, or clear the link with null. */
export function setExternalReferenceJson(tokenId: number, key: EvmKeyRef | null): SmartContractTypeValues {
  if (!key) return { token_id: tokenIdHex(tokenId), external_reference: { None: [] } };
  const hex = key.publicKeyHex.replace(/^0x/, "");
  if (!/^04[0-9a-fA-F]{128}$/.test(hex)) throw new Error("demo key must be a 65-byte uncompressed secp256k1 key");
  return {
    token_id: tokenIdHex(tokenId),
    external_reference: {
      Some: [{
        contract_address: { index: CIS8.index, subindex: 0 },
        kind: { Cis8: [{ namespace: key.namespace, key_type: key.keyType, public_key: Array.from(Buffer.from(hex, "hex")) }] },
      }],
    },
  };
}

export function serializeSetExternalReference(schema: ArrayBuffer, tokenId: number, key: EvmKeyRef | null): Parameter.Type {
  return serializeUpdateContractParameters(
    ContractName.fromString("CIS-8004"),
    EntrypointName.fromString("setExternalReference"),
    setExternalReferenceJson(tokenId, key),
    schema,
  );
}

/** Reads the registry's schema from chain and refuses to run if the instance now runs a different module. */
export async function loadPinnedSchema(client: ConcordiumGRPCNodeClient): Promise<ArrayBuffer> {
  const info = await client.getInstanceInfo(ContractAddress.create(CIS8004.index, 0n));
  if (info.sourceModule.moduleRef !== CIS8004.moduleRef) {
    throw new Error(`CIS-8004 now runs module ${info.sourceModule.moduleRef}, not the pinned ${CIS8004.moduleRef}`);
  }
  const schema = await getEmbeddedModuleSchema(await client.getModuleSource(info.sourceModule));
  if (!schema) throw new Error("CIS-8004 module has no embedded schema");
  return schema.buffer as ArrayBuffer;
}

/**
 * Sends setExternalReference from the demo operator account and waits for finalization.
 * This account owns only the demo agent; its key is not the validator key.
 */
export async function sendSetExternalReference(
  client: ConcordiumGRPCNodeClient,
  sender: string,
  signingKeyHex: string,
  schema: ArrayBuffer,
  tokenId: number,
  key: EvmKeyRef | null,
): Promise<string> {
  const account = AccountAddress.fromBase58(sender);
  const tx = Transaction.updateContract(
    {
      amount: CcdAmount.zero(),
      address: ContractAddress.create(CIS8004.index, 0n),
      receiveName: ReceiveName.fromString("CIS-8004.setExternalReference"),
      message: serializeSetExternalReference(schema, tokenId, key),
    },
    Energy.create(30_000),
  ).addMetadata({ sender: account, nonce: (await client.getNextAccountNonce(account)).nonce });
  const hash = await client.sendTransaction(await Transaction.signAndFinalize(tx.build(), buildBasicAccountSigner(signingKeyHex)));
  const final = await client.waitForTransactionFinalization(hash, 180_000);
  if (!final.summary) throw new Error("finalized with an unreadable outcome");
  if (isRejectTransaction(final.summary)) {
    const r = final.summary.rejectReason as { tag?: string; rejectReason?: number };
    throw new Error(`Concordium rejected setExternalReference (${r.tag ?? "rejected"} ${r.rejectReason ?? ""})`.trim());
  }
  return TransactionHash.toHexString(hash);
}
