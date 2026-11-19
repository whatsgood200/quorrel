import type { IssueStep } from "@/lib/domain";

const STEPS: { key: IssueStep; label: string }[] = [
  { key: "bound", label: "Bound on Concordium" },
  { key: "verified", label: "Verified by Quorrel" },
  { key: "written", label: "Written on Base" },
];

/** The mark's journey from Concordium to Base. `reached` is the last completed step. */
export function CrossingRail({ reached }: { reached: IssueStep | null }) {
  const index = reached ? STEPS.findIndex((s) => s.key === reached) : -1;
  const left = 8 + ((index + 1) / STEPS.length) * 84;
  return (
    <div className="rail" role="group" aria-label="Mark issuance progress">
      <div className="shore">
        <h3>Concordium</h3>
        <p>testnet, agent registry 12802 and key registry 12801</p>
      </div>
      <div className="water">
        <div className="water-line" />
        <div className="water-mark" style={{ left: `${left}%` }} aria-hidden="true">
          Q
        </div>
        <ol className="water-steps" style={{ listStyle: "none", margin: 0 }}>
          {STEPS.map((s, i) => (
            <li key={s.key} className={i <= index ? "done" : undefined}>
              {s.label}
            </li>
          ))}
        </ol>
      </div>
      <div className="shore">
        <h3>Base Sepolia</h3>
        <p>ERC-8004 reputation registry</p>
      </div>
    </div>
  );
}
