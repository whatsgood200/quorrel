import { secp256k1 } from "@noble/curves/secp256k1";
import { keccak_256 } from "@noble/hashes/sha3";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { fail, ok, type Result } from "../result";

/** Base Sepolia, the only EVM network Quorrel writes to. */
export const BASE_SEPOLIA = {
  chainId: 84532,
  hexId: "0x14a34",
  name: "Base Sepolia",
  rpc: "https://sepolia.base.org",
  explorer: "https://base-sepolia.blockscout.com",
} as const;

/** The slice of EIP-1193 we use. */
export interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

export function injectedEthereum(): Eip1193 | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum;
  return eth && typeof eth.request === "function" ? eth : null;
}

/** Maps wallet errors onto our codes. 4001 is the EIP-1193 "user rejected" code. */
export function walletError(e: unknown, action: string): Result<never> {
  const code = (e as { code?: number })?.code;
  if (code === 4001) return fail("USER_REJECTED", `You declined ${action} in your wallet.`);
  // -32002: the wallet already has a request of this kind waiting for the user.
  if (code === -32002) return fail("WALLET_BUSY", "MetaMask already has a request open. Open MetaMask from the browser toolbar, approve or close it, then try again.");
  const msg = String((e as { message?: string })?.message ?? e).slice(0, 160);
  return fail("NETWORK", `Your wallet could not complete ${action}: ${msg}`);
}

// ---------- pure helpers (tested without a wallet) ----------

const hex = (b: Uint8Array) => "0x" + bytesToHex(b);
const strip = (h: string) => h.replace(/^0x/, "");

/** EIP-191 personal_sign digest of raw bytes. */
export function personalDigest(message: Uint8Array): Uint8Array {
  const prefix = utf8ToBytes(`\x19Ethereum Signed Message:\n${message.length}`);
  const all = new Uint8Array(prefix.length + message.length);
  all.set(prefix);
  all.set(message, prefix.length);
  return keccak_256(all);
}

/** Recovers the 65-byte uncompressed public key (04 prefix, hex without 0x) from a personal_sign signature. */
export function recoverPublicKey(message: Uint8Array, signature: string): string {
  const sig = hexToBytes(strip(signature));
  if (sig.length !== 65) throw new Error("signature must be 65 bytes");
  let v = sig[64];
  if (v >= 27) v -= 27;
  if (v !== 0 && v !== 1) throw new Error("bad recovery id");
  const point = secp256k1.Signature.fromCompact(sig.slice(0, 64)).addRecoveryBit(v).recoverPublicKey(personalDigest(message));
  return point.toHex(false);
}

/** Ethereum address (lowercase) of a 65-byte uncompressed public key. */
export function addressOfPublicKey(pub65Hex: string): string {
  const pub = hexToBytes(strip(pub65Hex));
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("expected a 65-byte uncompressed key");
  return hex(keccak_256(pub.slice(1)).slice(12));
}

/** Function selector of a Solidity signature such as "claim(uint256,uint256)". */
export const selector = (sig: string) => hex(keccak_256(utf8ToBytes(sig)).slice(0, 4));

/** Calldata for a function whose arguments are all uint256. */
export function encodeUintCall(sig: string, args: (number | bigint)[]): string {
  return selector(sig) + args.map((a) => BigInt(a).toString(16).padStart(64, "0")).join("");
}

/** The message whose signature reveals the wallet's public key (CIS-8 binds the key, not the address). */
export const revealMessage = (address: string) =>
  `Quorrel: reveal the public key of ${address.toLowerCase()} so it can be bound to your Concordium account on Concordium testnet. This signature authorises nothing else.`;

// ---------- wallet calls ----------

export async function connect(eth: Eip1193): Promise<Result<string>> {
  try {
    const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
    if (!accounts?.[0]) return fail("NO_WALLET", "Your wallet returned no account. Unlock it and try again.");
    return ok(accounts[0].toLowerCase());
  } catch (e) {
    return walletError(e, "the connection");
  }
}

/** Switches to Base Sepolia, adding it when the wallet does not know it (EIP-3085 code 4902). */
export async function ensureBaseSepolia(eth: Eip1193): Promise<Result<true>> {
  try {
    if (((await eth.request({ method: "eth_chainId" })) as string).toLowerCase() === BASE_SEPOLIA.hexId) return ok(true);
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: BASE_SEPOLIA.hexId }] });
    } catch (e) {
      if ((e as { code?: number })?.code !== 4902) throw e;
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: BASE_SEPOLIA.hexId, chainName: BASE_SEPOLIA.name, rpcUrls: [BASE_SEPOLIA.rpc],
          nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 }, blockExplorerUrls: [BASE_SEPOLIA.explorer],
        }],
      });
    }
    const now = ((await eth.request({ method: "eth_chainId" })) as string).toLowerCase();
    return now === BASE_SEPOLIA.hexId ? ok(true) : fail("WRONG_NETWORK", "Switch your wallet to Base Sepolia (chain 84532).");
  } catch (e) {
    const r = walletError(e, "the network switch");
    return (e as { code?: number })?.code === 4001 ? fail("WRONG_NETWORK", "Quorrel needs Base Sepolia (chain 84532). Switch networks in your wallet.") : r;
  }
}

/** personal_sign over raw bytes; returns the signature after checking it really came from `address`. */
export async function signBytes(eth: Eip1193, address: string, message: Uint8Array): Promise<Result<{ signature: string; publicKey: string }>> {
  try {
    const signature = (await eth.request({ method: "personal_sign", params: [hex(message), address] })) as string;
    const publicKey = recoverPublicKey(message, signature);
    if (addressOfPublicKey(publicKey) !== address.toLowerCase()) {
      return fail("INVALID_INPUT", "The signature came from a different account than the one connected. Reconnect your wallet.");
    }
    return ok({ signature, publicKey });
  } catch (e) {
    return walletError(e, "the signature");
  }
}

/** Sends a zero-value call and waits for the receipt. A mined failure returns REVERTED with the hash. */
export async function sendCall(eth: Eip1193, from: string, to: string, data: string, describeRevert: (data: string) => string): Promise<Result<{ tx: string }>> {
  const net = await ensureBaseSepolia(eth);
  if (!net.ok) return net;
  // Simulate first, so a refusal costs no gas and comes back with the contract's own reason.
  const sim = await rpc("eth_call", [{ from, to, data }, "latest"]);
  if (!sim.ok) return fail("REVERTED", describeRevert(sim.error.message));
  let tx: string;
  try {
    tx = (await eth.request({ method: "eth_sendTransaction", params: [{ from, to, data }] })) as string;
  } catch (e) {
    return walletError(e, "the transaction");
  }
  for (let i = 0; i < 90; i++) {
    const r = await rpc("eth_getTransactionReceipt", [tx]);
    const receipt = r.ok ? (r.data as { status?: string } | null) : null;
    if (receipt?.status === "0x1") return ok({ tx });
    if (receipt?.status === "0x0") return fail("REVERTED", "The transaction was mined and then reverted.", tx);
    await new Promise((res) => setTimeout(res, 2000));
  }
  return fail("NETWORK", "The transaction was sent but no receipt arrived within three minutes. Check the explorer.", tx);
}

/** JSON-RPC against the public Base Sepolia endpoint. A revert's data is returned in the error message. */
export async function rpc(method: string, params: unknown[]): Promise<Result<unknown>> {
  try {
    const res = await fetch(BASE_SEPOLIA.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await res.json()) as { result?: unknown; error?: { message?: string; data?: unknown } };
    if (j.error) return fail("NETWORK", typeof j.error.data === "string" ? j.error.data : String(j.error.message ?? "rpc error"));
    return ok(j.result ?? null);
  } catch {
    return fail("NETWORK", "Could not reach Base Sepolia. Try again in a moment.");
  }
}
