import { z } from "zod";
import { fail, ok, type Result } from "../result";

const statusSchema = z.object({
  // A plain union: two branches share status "finalized", which a discriminated union cannot hold.
  data: z.union([
    z.object({ status: z.literal("received") }),
    z.object({ status: z.literal("committed") }),
    z.object({ status: z.literal("finalized"), outcome: z.literal("success"), contractUpdate: z.boolean() }),
    z.object({ status: z.literal("finalized"), outcome: z.literal("rejected"), reason: z.string().max(200) }),
  ]),
});

/**
 * Waits until a Concordium transaction is finalized, by asking the Quorrel attester (which reads the node over gRPC).
 * The browser cannot reach a node through Concordium Wallet for Web's own connection from our origin ("Failed to
 * fetch", seen live 28 Nov), so the wallet only signs and sends; status comes from here.
 * Unknown, received and committed all mean "keep waiting"; a network hiccup also just waits for the next poll.
 */
export async function waitFinalized(
  attesterUrl: string,
  hash: string,
  opts: { fetch?: typeof fetch; intervalMs?: number; timeoutMs?: number; now?: () => number } = {},
): Promise<Result<true>> {
  if (!/^[0-9a-f]{64}$/i.test(hash)) return fail("NETWORK", "The wallet returned a transaction hash this page does not accept.");
  const f = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const interval = opts.intervalMs ?? 3_000;
  const deadline = now() + (opts.timeoutMs ?? 240_000);
  const base = attesterUrl.replace(/\/$/, "");
  while (now() < deadline) {
    try {
      const res = await f(`${base}/v1/concordium/tx/${hash.toLowerCase()}`, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) {
        const p = statusSchema.safeParse(await res.json());
        if (p.success && p.data.data.status === "finalized") {
          const d = p.data.data;
          if (d.outcome === "rejected") return fail("REVERTED", `Concordium rejected the transaction (${d.reason}).`, hash);
          if (!d.contractUpdate) return fail("REVERTED", "The transaction finalized but was not a contract update.", hash);
          return ok(true);
        }
      }
    } catch {
      // the attester may be waking up or the connection dropped: try again on the next poll
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  return fail("NETWORK", "The transaction was sent but has not finalized after four minutes. Check it on the explorer, then reload this page.", hash);
}
