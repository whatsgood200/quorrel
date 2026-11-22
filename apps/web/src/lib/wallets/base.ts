import { z } from "zod";
import { fail, ok, type Result } from "../result";
import { BASE_SEPOLIA, encodeUintCall, rpc } from "./evm";

export const IDENTITY_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e";

const word = (data: string, i: number) => data.slice(2 + i * 64, 2 + (i + 1) * 64);

/** ownerOf on the ERC-8004 IdentityRegistry; null when the token does not exist. */
export async function ownerOf(id: number): Promise<Result<string | null>> {
  const r = await rpc("eth_call", [{ to: IDENTITY_REGISTRY, data: encodeUintCall("ownerOf(uint256)", [id]) }, "latest"]);
  if (!r.ok) return /revert|nonexistent|invalid token/i.test(r.error.message) || r.error.message.startsWith("0x") ? ok(null) : r;
  const data = String(r.data);
  return data.length >= 66 ? ok("0x" + word(data, 0).slice(24)) : ok(null);
}

const nftPage = z.object({
  items: z.array(z.object({ id: z.string().regex(/^[0-9]{1,15}$/), token: z.object({ address_hash: z.string() }) })).max(100),
});

/**
 * ERC-8004 agents held by `owner`. Blockscout's index finds the candidates; each is confirmed with ownerOf on
 * chain, since an indexer can lag a transfer.
 */
export async function agentsOwnedBy(owner: string): Promise<Result<number[]>> {
  let page: z.infer<typeof nftPage>;
  try {
    const res = await fetch(`${BASE_SEPOLIA.explorer}/api/v2/addresses/${owner}/nft?type=ERC-721`, { signal: AbortSignal.timeout(20_000) });
    const p = nftPage.safeParse(await res.json());
    if (!p.success) return fail("NETWORK", "The Base Sepolia explorer returned data this page does not accept.");
    page = p.data;
  } catch {
    return fail("NETWORK", "Could not reach the Base Sepolia explorer to list your agents. Try again in a moment.");
  }
  const ids = page.items
    .filter((i) => i.token.address_hash.toLowerCase() === IDENTITY_REGISTRY.toLowerCase())
    .map((i) => Number(i.id))
    .slice(0, 20);
  const owners = await Promise.all(ids.map((id) => ownerOf(id)));
  return ok(ids.filter((_, i) => owners[i].ok && (owners[i] as { data: string | null }).data === owner.toLowerCase()));
}

export interface Job {
  id: number;
  poster: string;
  rewardWei: bigint;
  status: "open" | "claimed" | "cancelled";
  claimedBy: number;
  title: string;
}

/** Decodes the return data of BountyBoard.job(uint256): a dynamic tuple (address, uint96, uint8, uint256, string). */
export function decodeJob(id: number, data: string): Job {
  const head = Number(BigInt("0x" + word(data, 0))) / 32; // offset of the tuple, in words
  const w = (i: number) => word(data, head + i);
  const strAt = head + Number(BigInt("0x" + w(4))) / 32;
  const len = Number(BigInt("0x" + word(data, strAt)));
  if (len > 500) throw new Error("job title too long");
  const bytes = data.slice(2 + (strAt + 1) * 64, 2 + (strAt + 1) * 64 + len * 2);
  const title = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes.match(/../g) ?? [], (h) => parseInt(h, 16)));
  const status = (["open", "claimed", "cancelled"] as const)[Number(BigInt("0x" + w(2)))];
  if (!status) throw new Error("unknown job status");
  return { id, poster: "0x" + w(0).slice(24), rewardWei: BigInt("0x" + w(1)), status, claimedBy: Number(BigInt("0x" + w(3))), title };
}

export async function readJobs(board: string): Promise<Result<Job[]>> {
  const count = await rpc("eth_call", [{ to: board, data: encodeUintCall("jobCount()", []) }, "latest"]);
  if (!count.ok) return count;
  // An address without code answers "0x": no board is deployed there.
  if (!/^0x[0-9a-f]{64}$/i.test(String(count.data))) return fail("NOT_FOUND", "No bounty board is deployed at the configured address on Base Sepolia.");
  const n = Math.min(Number(BigInt(String(count.data))), 50);
  const raw = await Promise.all(Array.from({ length: n }, (_, i) => rpc("eth_call", [{ to: board, data: encodeUintCall("job(uint256)", [i]) }, "latest"])));
  try {
    return ok(raw.flatMap((r, i) => (r.ok ? [decodeJob(i, String(r.data))] : [])));
  } catch {
    return fail("NETWORK", "The bounty board returned data this page does not accept.");
  }
}

/** Formats wei as test ETH for display, e.g. "0.02 ETH". */
export const formatEth = (wei: bigint) => `${(Number(wei / BigInt(1e12)) / 1e6).toString()} ETH`;
