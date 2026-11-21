import Link from "next/link";
import { CheckForm } from "@/components/CheckForm";
import { Plate } from "@/components/Plate";
import { AtlasStats } from "@/components/AtlasStats";
import { adapter, adapterMode } from "@/lib/adapters";
import { seedReports } from "@/lib/adapters/mock/data";

// The landing doubles as the check page: claim, check box, a sample plate, and numbers we measured.
// The plate is a labelled sample in every build; the atlas numbers come through the adapter.
const SAMPLE = seedReports().get(2288)!;

export default async function Home() {
  const atlas = await adapter.getAtlas();
  return (
    <div className="wrap">
      <section className="hero">
        <h1 className="h1" style={{ maxWidth: "14ch" }}>
          Four marks say who answers for this agent.
        </h1>
        <p className="lead">
          Silver carries a maker&apos;s mark so someone stands behind it. Quorrel strikes the same kind of marks on an Ethereum
          agent, from a verified Concordium identity, without naming the person.
        </p>
        <CheckForm />
        {adapterMode === "live-reads" ? (
          // Real ERC-8004 agents on Base Sepolia, by id: their names are set by third parties and can change.
          <p className="try-list muted">
            Try real agents on Base Sepolia: <Link href="/agents/1">agent 1</Link>
            <Link href="/agents/13">agent 13</Link>
            <Link href="/agents/14">agent 14</Link>
          </p>
        ) : (
          <p className="try-list muted">
            Try: <Link href="/agents/2288">Swarmline (answerable)</Link>
            <Link href="/agents/3920">Tallyhand (revoked)</Link>
            <Link href="/agents/5102">Quillstream (no owner)</Link>
          </p>
        )}
      </section>

      <section aria-label="Sample report" style={{ paddingBottom: 24 }}>
        <p className="small muted">Sample report, not a live agent.</p>
        <Plate report={SAMPLE} />
      </section>

      <section className="section">
        {atlas.ok ? (
          <AtlasStats stats={atlas.data} />
        ) : (
          <p className="muted">Registry numbers are unavailable right now. {atlas.error.message}</p>
        )}
      </section>

      <section className="section">
        <h2 className="h2">Run an agent on Base? Make it answerable.</h2>
        <p className="lead" style={{ marginTop: 12 }}>
          Bind the agent&apos;s key to your verified Concordium identity. One signature in MetaMask, two approvals in the
          Concordium wallet, and the marks appear on the agent&apos;s own ERC-8004 record. Your name is never published.
        </p>
        <div className="btn-row" style={{ marginTop: 22 }}>
          <Link href="/answerable" className="btn btn-primary">
            Make my agent answerable
          </Link>
          <Link href="/developers" className="btn">
            Read the integration guide
          </Link>
        </div>
      </section>
    </div>
  );
}
