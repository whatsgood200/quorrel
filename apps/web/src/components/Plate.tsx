import type { AgentReport } from "@/lib/domain";
import { dateUtc, explorer, monthYear } from "@/lib/format";
import { Punch } from "./Punch";

const STATUS_LABEL = {
  answerable: "Answerable",
  revoked: "Revoked",
  not_answerable: "No answerable owner",
} as const;

export function Plate({ report }: { report: AgentReport }) {
  const { agent, marks, status } = report;
  const revoked = status === "revoked";
  return (
    <article className="plate" aria-label={`Report for ${agent.name}`}>
      <div className="plate-head">
        <div>
          <h2 className="plate-name">{agent.name}</h2>
          <p className="plate-sub">
            {agent.description && `${agent.description.replace(/[.!?]\s*$/, "")}${agent.description.endsWith("…") ? "" : "."} `}ERC-8004 id {agent.erc8004Id} on {agent.chainName}.
          </p>
        </div>
        <span className={`status status-${status}`}>
          <StatusIcon status={status} />
          {STATUS_LABEL[status]}
        </span>
      </div>

      {marks ? (
        <div className="punches">
          <Punch
            kind="owner"
            value={marks.owner.fleetSize.toLocaleString("en-GB")}
            title="Owner"
            caption={`One verified person, running ${marks.owner.fleetSize.toLocaleString("en-GB")} ${marks.owner.fleetSize === 1 ? "agent" : "agents"}.`}
            revoked={revoked}
          />
          <Punch
            kind="verifiedBy"
            value={marks.verifiedBy.short}
            title="Verified by"
            caption={verifiedByCaption(marks.verifiedBy.name)}
            revoked={revoked}
          />
          <Punch
            kind="traceable"
            value={`${marks.traceable.threshold} of ${marks.traceable.guardianIds.length}`}
            title="Traceable"
            caption={`A court order and ${marks.traceable.threshold} of ${marks.traceable.guardianIds.length} privacy guardians can name the owner.`}
            revoked={revoked}
          />
          <Punch
            kind="validTo"
            value={marks.validTo.yearMonth.slice(0, 4)}
            title="Valid to"
            caption={`${monthYear(marks.validTo.yearMonth)}, when the identity credential expires.`}
            revoked={revoked}
          />
        </div>
      ) : (
        <p className="empty-punches">
          This agent has no Quorrel marks. Nobody has shown that a verified, answerable person stands behind it. If it is
          yours, <a href="/answerable">make it answerable</a>.
        </p>
      )}

      {revoked && report.revocation && (
        <p className="revoked-note">
          <strong>Revoked {dateUtc(report.revocation.at)}.</strong> {sentence(report.revocation.reasons)} Contracts using
          QuorrelGate now refuse this agent.{" "}
          {report.revocation.concordiumTx && (
            <>
              <a href={explorer.concordiumTx(report.revocation.concordiumTx)}>Revocation on Concordium</a>,{" "}
            </>
          )}
          <a href={explorer.baseTx(report.revocation.baseTx)}>mark withdrawn on Base</a>.
        </p>
      )}

      {report.concordium && report.base && (
        <div className="proof">
          {report.concordium.bindTx && <a href={explorer.concordiumTx(report.concordium.bindTx)}>Key bound on Concordium</a>}
          {report.concordium.registerTx && <a href={explorer.concordiumTx(report.concordium.registerTx)}>Agent registry entry</a>}
          <a href={explorer.baseTx(report.base.feedbackTx)}>Mark written on Base</a>
          {report.evidence && <a href={report.evidence.uri}>Evidence file and its hash</a>}
        </div>
      )}
    </article>
  );
}

/**
 * Testnet identities from Concordium's own test issuer carry test data, so the caption says so; we make no claim about
 * how any provider is regulated.
 */
export function verifiedByCaption(name: string): string {
  return /testnet ip|test identity/i.test(name)
    ? `${name}: Concordium's test issuer. A test identity, no documents checked.`
    : `${name}, the identity provider that verified the owner.`;
}

/** Joins recorded reasons into one sentence: "Agent revoked on Concordium; bound key changed." */
function sentence(reasons: string[]): string {
  if (reasons.length === 0) return "The mark was withdrawn.";
  const text = reasons.join("; ");
  return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}

function StatusIcon({ status }: { status: AgentReport["status"] }) {
  if (status === "answerable") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    );
  }
  if (status === "revoked") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
