import { keccak_256 } from "@noble/hashes/sha3";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

/**
 * Ethereum address of an uncompressed secp256k1 public key, as CIS-8 stores it.
 * CIS-8 on testnet accepts only the 65-byte form with the 04 prefix (spike 4), so anything else is refused here too.
 * Returns the lowercase 0x address, or null for malformed input.
 */
export function evmAddressFromUncompressed(publicKeyHex: string): string | null {
  const hex = publicKeyHex.toLowerCase().replace(/^0x/, "");
  if (!/^04[0-9a-f]{128}$/.test(hex)) return null;
  const xy = hexToBytes(hex.slice(2));
  return "0x" + bytesToHex(keccak_256(xy).slice(-20));
}

/**
 * A CIS-8 binding proves control of a private key, and an EOA has the same address on every EVM chain,
 * so any eip155 namespace is acceptable. Contract wallets are out of scope: CIS-8 only verifies EOA signatures.
 */
export function isEvmNamespace(namespace: string): boolean {
  return /^eip155:[0-9]{1,32}$/.test(namespace);
}

export const sameAddress = (a: string | null | undefined, b: string | null | undefined): boolean =>
  !!a && !!b && /^0x[0-9a-fA-F]{40}$/.test(a) && a.toLowerCase() === b.toLowerCase();
