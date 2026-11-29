import { z } from "zod";
import type { AgentReport } from "../domain";
import { ATLAS } from "../measurements";
import { fail, ok, type Result } from "../result";
import { mockAdapter } from "./mock";
import type { QuorrelAdapter } from "./types";

/**
 * Live reads through the Quorrel attester; wallet and chain writes still come from the mock until the
 * contracts are deployed (Phase 4 swaps them one at a time).
 *
 * Attester responses are validated strictly before rendering: links must be https, hashes hex, strings bounded.
 * A compromised or buggy attester can therefore not inject a javascript: link or malformed data into the page.
 */
const hex64 = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const httpsUrl = z.string().url().max(300).refine((u) => u.startsWith("https://") || /^http:\/\/localhost(:\d+)?\//.test(u), "https only");
const text = (max: number) => z.string().max(max);

const reportSchema = z.object({
  status: z.enum(["answerable", "revoked", "not_answerable"]),
  agent: z.object({
    erc8004Id: z.number().int().nonnegative(),
    name: text(80),
    description: text(280),
    owner: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
    chainName: z.literal("Base Sepolia"),
    chainId: z.number().int(),
  }),
  concordium: z.object({ badge: text(40), tokenId: z.number().int().nonnegative(), ownerAccount: text(60) }).optional(),
  marks: z
    .object({
      owner: z.object({ fleetSize: z.number().int().nonnegative() }),
      verifiedBy: z.object({ idpId: z.number().int(), name: text(80), short: text(6) }),
      traceable: z.object({ guardianIds: z.array(z.number().int()).max(20), threshold: z.number().int().positive() }),
      validTo: z.object({ yearMonth: z.string().regex(/^\d{4}-\d{2}$/) }),
    })
    .optional(),
  base: z.object({ feedbackTx: hex64, feedbackIndex: z.number().int(), writtenAt: z.string().max(40) }).optional(),
  revocation: z.object({ reasons: z.array(text(200)).max(20), baseTx: hex64, at: z.string().max(40) }).optional(),
  evidence: z.object({ uri: httpsUrl, sha256: hex64 }).optional(),
  sample: z.literal(false),
});

const marksSchema = z
  .array(z.object({ erc8004AgentId: z.number().int().nonnegative(), boundKey: z.string().max(80), badge: z.string().max(64).nullable() }).passthrough())
  .max(10_000);

const envelope = <T extends z.ZodTypeAny>(data: T) => z.object({ data: data.nullable(), error: z.string().nullable() });

export function liveAdapter(attesterUrl: string): QuorrelAdapter {
  const base = attesterUrl.replace(/\/$/, "");

  /**
   * The attester may run on a free host that sleeps when idle and takes about a minute to wake.
   * A quick first attempt, then one patient retry, so a sleeping host never shows as an error.
   */
  async function getJson(path: string): Promise<Result<{ status: number; body: unknown }>> {
    for (const timeout of [15_000, 75_000]) {
      try {
        const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(timeout) });
        // 502 to 504 come from the host's proxy while the service is starting.
        if (res.status >= 502 && res.status <= 504 && timeout === 15_000) continue;
        return ok({ status: res.status, body: await res.json() });
      } catch {
        // timeout or connection refused: try once more with the long timeout
      }
    }
    return fail("NETWORK", "Could not reach the Quorrel attester. Try again in a moment.");
  }

  async function reportById(id: number): Promise<Result<AgentReport>> {
    const r = await getJson(`/v1/agents/${id}`);
    if (!r.ok) return r;
    if (r.data.status === 404) return fail("NOT_FOUND", `No ERC-8004 agent ${id} on Base Sepolia.`);
    if (r.data.status === 429) return fail("NETWORK", "Too many checks from this connection. Wait ten seconds and try again.");
    // The attester is re-reading its marks from Base after a restart; the chain may say answerable, so do not guess.
    if (r.data.status === 503) return fail("NETWORK", "The attester has just restarted and is re-reading its marks from Base. Try again in a minute.");
    const parsed = envelope(reportSchema).safeParse(r.data.body);
    if (!parsed.success || !parsed.data.data) return fail("NETWORK", "The attester returned data this page does not accept.");
    return ok(parsed.data.data as AgentReport);
  }

  return {
    ...mockAdapter,
    kind: "mock", // writes are still simulated; the banner says which parts are live

    async getReport(query) {
      const q = query.trim();
      if (!q) return fail("INVALID_INPUT", "Enter an ERC-8004 agent id, an 0x address or a Concordium badge.");
      if (/^[0-9]{1,15}$/.test(q)) return reportById(Number(q));
      if (!/^0x[0-9a-fA-F]{40}$/.test(q) && !/^[1-9A-HJ-NP-Za-km-z]{10,40}$/.test(q)) {
        return fail("INVALID_INPUT", "That is not an agent id, an 0x address or a Concordium badge.");
      }
      // Addresses and badges resolve through the attester's list of marked agents.
      const r = await getJson("/marks");
      if (!r.ok) return r;
      const parsed = envelope(marksSchema).safeParse(r.data.body);
      if (!parsed.success || !parsed.data.data) return fail("NETWORK", "The attester returned data this page does not accept.");
      const hit = parsed.data.data.find((m) => m.boundKey.toLowerCase() === q.toLowerCase() || m.badge === q);
      if (!hit) {
        return fail("NOT_FOUND", `No marked agent matches "${q}". Unmarked agents can be checked by their ERC-8004 id.`);
      }
      return reportById(hit.erc8004AgentId);
    },

    async getAtlas() {
      return ok(ATLAS);
    },
  };
}
