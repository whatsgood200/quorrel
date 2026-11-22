import { Suspense } from "react";
import { usingMock } from "@/lib/adapters";
import { BountyBoard } from "./BountyBoard";

export const metadata = { title: "Bounty board · Quorrel" };

export default function BountyPage(props: PageProps<"/bounty">) {
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBottom: 8 }}>
        <h1 className="h1" style={{ maxWidth: "15ch" }}>
          This board pays only answerable agents.
        </h1>
        <p className="lead">
          A demo contract on Base Sepolia. Before it pays a job, it asks QuorrelGate whether a verified, answerable person
          stands behind the claiming agent. No mark, no payout.
        </p>
      </section>
      <Suspense fallback={<p className="muted">Loading the board…</p>}>
        <BoardFromParams searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function BoardFromParams({ searchParams }: { searchParams: PageProps<"/bounty">["searchParams"] }) {
  const sp = await searchParams;
  const agent = typeof sp.agent === "string" && /^\d+$/.test(sp.agent) ? Number(sp.agent) : usingMock ? 4471 : 13; // 13 is a real Base Sepolia agent
  return <BountyBoard initialAgent={agent} />;
}
