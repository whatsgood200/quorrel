import type { AtlasStats as Stats } from "@/lib/domain";

export function AtlasStats({ stats }: { stats: Stats }) {
  return (
    <div className="stats">
      <div>
        <h2 className="h2">The registry today</h2>
        <p className="small muted" style={{ marginTop: 6 }}>
          {stats.network} Agent Registry, {new Date(stats.asOf).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
          Our survey of every record; the script is in the repository.
        </p>
      </div>
      <div className="stat">
        <b>{stats.agents.toLocaleString("en-GB")}</b>
        <span>registered agents</span>
      </div>
      <div className="stat">
        <b>{stats.owners.toLocaleString("en-GB")}</b>
        <span>owners behind them</span>
      </div>
      <div className="stat stat-alarm">
        <b>{stats.crossChainLinked}</b>
        <span>linked to another chain</span>
      </div>
      <div className="stat">
        <b>{stats.brokenBadgePct}%</b>
        <span>badges pointing at a missing or changed card</span>
      </div>
    </div>
  );
}
