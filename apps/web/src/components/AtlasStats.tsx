import type { AtlasStats as Stats } from "@/lib/domain";

const n = (x: number) => x.toLocaleString("en-GB");

export function AtlasStats({ stats }: { stats: Stats }) {
  const linkedPct = Math.round((stats.crossChainLinked / stats.agents) * 100);
  return (
    <div className="stats">
      <div>
        <h2 className="h2">The registry today</h2>
        <p className="small muted" style={{ marginTop: 6 }}>
          {stats.network} Agent Registry, read record by record from chain state on{" "}
          {new Date(stats.asOf).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. Feedback
          scanned on Base Sepolia&apos;s ERC-8004 registry. Scripts are in the repository.
        </p>
      </div>
      <div className="stat">
        <b>{n(stats.agents)}</b>
        <span>registered agents</span>
      </div>
      <div className="stat">
        <b>{linkedPct}%</b>
        <span>
          link a key on another chain ({n(stats.crossChainLinked)} agents)
        </span>
      </div>
      <div className="stat">
        <b>{n(stats.evmLinked)}</b>
        <span>of those links are Ethereum keys</span>
      </div>
      <div className="stat stat-alarm">
        <b>{stats.erc8004FeedbackFromConcordium}</b>
        <span>
          of the first {n(stats.erc8004FeedbackScanned)} ERC-8004 reviews on Base Sepolia mention Concordium
        </span>
      </div>
    </div>
  );
}
