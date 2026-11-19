"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CheckForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = q.trim();
    if (!v) {
      setError("Enter an ERC-8004 agent id, an 0x address or a Concordium badge.");
      return;
    }
    setError(null);
    router.push(`/agents/${encodeURIComponent(v)}`);
  }

  return (
    <>
      <form className="check-form" role="search" onSubmit={submit} noValidate>
        <label htmlFor="agent-query" style={{ position: "absolute", left: -9999 }}>
          Agent id, 0x address or Concordium badge
        </label>
        <input
          id="agent-query"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Agent id, 0x… or badge"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby="agent-query-hint"
        />
        <button className="btn btn-primary" type="submit">
          Check agent
        </button>
      </form>
      <p id="agent-query-hint" className="field-hint" role={error ? "alert" : undefined}>
        {error ?? "No wallet needed. Reads ERC-8004 on Base Sepolia and the Concordium registry."}
      </p>
    </>
  );
}
