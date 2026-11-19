import { Suspense } from "react";
import { AgentView } from "./AgentView";

export default function AgentPage(props: PageProps<"/agents/[id]">) {
  return (
    <Suspense fallback={<div className="wrap"><div className="skeleton" aria-hidden="true" /></div>}>
      <AgentFromParams params={props.params} />
    </Suspense>
  );
}

async function AgentFromParams({ params }: { params: PageProps<"/agents/[id]">["params"] }) {
  const query = decodeURIComponent((await params).id);
  return <AgentView key={query} query={query} />;
}
