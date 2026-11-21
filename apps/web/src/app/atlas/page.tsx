import { AtlasStats } from "@/components/AtlasStats";
import { adapter } from "@/lib/adapters";

export const metadata = { title: "Atlas · Quorrel" };

export default async function AtlasPage() {
  const atlas = await adapter.getAtlas();
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBottom: 24 }}>
        <h1 className="h1" style={{ maxWidth: "15ch" }}>
          Half of Concordium&apos;s agents point elsewhere. Ethereum cannot see it.
        </h1>
        <p className="lead">
          We read every record in Concordium&apos;s Agent Registry from chain state. Nearly half link a key on another chain,
          hundreds of them Ethereum keys. But the chain on the other end has no way to read that link: Ethereum contracts
          cannot query Concordium.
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
          <dd>2,464 of 5,176 mainnet agents (48%), held by 37 owners, link a key on another chain: 596 Ethereum keys, 565 NEAR, 470 Concordium, 411 Solana, 380 Cosmos and 41 Fetch.ai. On testnet, 230 of 1,308 do.</dd>
          <dt>Seen from Ethereum</dt>
          <dd>Of the first 10,000 feedback entries in ERC-8004&apos;s reputation registry on Base Sepolia (up to block 39,900,861, written by 163 addresses), none mentions Concordium in its tags, link or endpoint. The scan to the current block is still running. Base mainnet was not scanned: its public endpoints refuse archive log queries.</dd>
          <dt>Correction</dt>
          <dd>Our first survey on 19 Nov reported zero linked agents. That was wrong: the registry indexer&apos;s agent list omits the link field, so we re-read all 6,484 agents directly from the contracts on 21 Nov.</dd>
          <dt>Broken badges</dt>
          <dd>In a random sample of 400 mainnet cards, 14% could not be fetched and 1.3% no longer matched their on-chain hash.</dd>
          <dt>Payments</dt>
          <dd>None of the 344 reachable mainnet cards declared x402 support, and about 7% listed an endpoint another agent could call.</dd>
          <dt>Method</dt>
          <dd>Agent list from the official registry indexer, then each agent re-read with the registry&apos;s own <code>agent_of</code> view (21 Nov 2026); our own fetch and SHA-256 of a random sample of cards (seed 7, 19 Nov); ERC-8004 feedback logs on Base Sepolia via its block explorer. Scripts: <code>scripts/survey/</code> and <code>scripts/spikes/bslogs.mjs</code> in the repository.</dd>
        </dl>
      </section>
    </div>
  );
}
