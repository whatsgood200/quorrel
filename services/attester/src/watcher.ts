import { z } from "zod";
import type { Outcome } from "./reconcile.js";
import type { Store } from "./state/store.js";

const eventsSchema = z.object({
  events: z.array(z.object({ tx_hash: z.string(), event_index: z.number(), token_id: z.number().int().nonnegative(), block_height: z.number() })),
});

/**
 * Two loops:
 * - poll: new registry events name agents to (re)check; this is how new marks are issued quickly.
 * - sweep: every agent we hold a mark for is re-checked on a timer, so revocations, expiry and card changes
 *   are caught even if an event was missed. Safety does not depend on event delivery.
 */
export class Watcher {
  private polling = false;
  private sweeping = false;

  constructor(
    private readonly indexerUrl: string,
    private readonly network: string,
    private readonly store: Store,
    private readonly reconcile: (tokenId: number) => Promise<Outcome>,
    private readonly log: (o: Outcome | { note: string }) => void,
  ) {}

  async poll(): Promise<number> {
    if (this.polling) return 0;
    this.polling = true;
    try {
      const res = await fetch(`${this.indexerUrl}/events/recent?network=${this.network}&limit=200`, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`indexer events: HTTP ${res.status}`);
      const parsed = eventsSchema.safeParse(await res.json());
      if (!parsed.success) throw new Error("indexer events: unexpected shape");
      const tokens = new Set<number>();
      for (const e of parsed.data.events) {
        if (this.store.rememberEvent(`${e.tx_hash}:${e.event_index}`)) tokens.add(e.token_id);
        this.store.state.lastEventBlock = Math.max(this.store.state.lastEventBlock, e.block_height);
      }
      let n = 0;
      for (const t of tokens) {
        this.log(await this.reconcile(t));
        if (++n % 10 === 0) this.store.save(); // a restart mid-poll loses at most ten re-checks
      }
      this.store.save();
      return tokens.size;
    } finally {
      this.polling = false;
    }
  }

  async sweep(): Promise<number> {
    if (this.sweeping) return 0;
    this.sweeping = true;
    try {
      const held = Object.values(this.store.state.marks).map((m) => m.tokenId);
      for (const t of held) this.log(await this.reconcile(t));
      return held.length;
    } finally {
      this.sweeping = false;
    }
  }
}
