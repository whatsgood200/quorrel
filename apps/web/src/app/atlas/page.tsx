import { AtlasStats } from "@/components/AtlasStats";
import { adapter } from "@/lib/adapters";

export const metadata = { title: "Atlas · Quorrel" };

export default async function AtlasPage() {
  const atlas = await adapter.getAtlas();
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBottom: 24 }}>
        <h1 className="h1" style={{ maxWidth: "15ch" }}>
          Concordium&apos;s agents have never left home.
        </h1>
        <p className="lead">
          We read every record in Concordium&apos;s Agent Registry and fetched a random sample of their agent cards. The
          registry works. It just does not reach the chains where agents do business.
        </p>
      </section>
      <section className="section">
        {atlas.ok ? <AtlasStats stats={atlas.data} /> : <p className="muted">{atlas.error.message}</p>}
      </section>
      <section className="section">
        <h2 className="h2">What we measured</h2>
        <dl className="kv">
          <dt>Owners</dt>
          <dd>5,176 agents belong to 114 accounts. One account owns 1,430; the six largest own 75%. A badge says a person exists, not how many agents they run, so Quorrel publishes fleet size as a mark.</dd>
          <dt>Other chains</dt>
          <dd>No agent on mainnet or testnet carries a link to an Ethereum, Solana or other key, although the key registry supports it.</dd>
          <dt>Broken badges</dt>
          <dd>In a random sample of 400 mainnet cards, 14% could not be fetched and 1.3% no longer matched their on-chain hash.</dd>
          <dt>Payments</dt>
          <dd>None of the 344 reachable mainnet cards declared x402 support, and about 7% listed an endpoint another agent could call.</dd>
          <dt>Method</dt>
          <dd>The official registry indexer on 19 Nov 2026, plus our own fetch and SHA-256 of each sampled card (random seed 7). Scripts: <code>scripts/survey/</code> in the repository.</dd>
        </dl>
      </section>
    </div>
  );
}
