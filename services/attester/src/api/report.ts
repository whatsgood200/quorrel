import type { Evidence } from "../core/evidence.js";
import type { BaseReader } from "../sources/base.js";
import { safeGet } from "../sources/safeFetch.js";
import type { Store } from "../state/store.js";

/** The public report for one ERC-8004 agent on Base. Same shape the web app renders. */
export interface AgentReport {
  status: "answerable" | "revoked" | "not_answerable";
  agent: { erc8004Id: number; name: string; description: string; owner: string; chainName: "Base Sepolia"; chainId: number };
  concordium?: { badge: string; tokenId: number; ownerAccount: string };
  marks?: {
    owner: { fleetSize: number };
    verifiedBy: { idpId: number; name: string; short: string };
    traceable: { guardianIds: number[]; threshold: number };
    validTo: { yearMonth: string };
  };
  base?: { feedbackTx: string; feedbackIndex: number; writtenAt: string };
  revocation?: { reasons: string[]; baseTx: string; at: string };
  evidence?: { uri: string; sha256: string };
  sample: false;
}

const MAX_META_BYTES = 64 * 1024;

/** Reads name and description from an ERC-8004 registration file. Never throws: unknown content gives placeholders. */
export async function readRegistration(uri: string | null): Promise<{ name: string; description: string }> {
  const fallback = { name: "Unnamed agent", description: "No readable registration file" };
  if (!uri) return fallback;
  let bytes: Uint8Array;
  try {
    if (uri.startsWith("data:")) {
      const m = /^data:application\/json(;charset=utf-8)?(;base64)?,(.*)$/is.exec(uri);
      if (!m || m[3].length > MAX_META_BYTES * 2) return fallback;
      bytes = m[2] ? Uint8Array.from(Buffer.from(m[3], "base64")) : new TextEncoder().encode(decodeURIComponent(m[3]));
      if (bytes.length > MAX_META_BYTES) return fallback;
    } else {
      bytes = await safeGet(uri, MAX_META_BYTES);
    }
    const j = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as { name?: unknown; description?: unknown };
    const clean = (v: unknown, max: number) => {
      if (typeof v !== "string") return "";
      const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
      if (t.length <= max) return t;
      // Cut at a word boundary and mark the cut, so a long description never ends mid-word.
      const cut = t.slice(0, max - 1);
      return cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(max / 2))).replace(/[\s,;:.-]+$/, "") + "…";
    };
    return { name: clean(j.name, 80) || fallback.name, description: clean(j.description, 280) || "" };
  } catch {
    // Refused fetch, bad encoding or bad JSON: the content is untrusted, so any failure shows the placeholder.
    return fallback;
  }
}

const shortIdp = (name: string) =>
  name
    .replace(/\b(testnet|staging)\b/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .join("")
    .slice(0, 4) || "IDP";

/** The chain shows a live mark that our records do not describe yet (still rebuilding after a restart). */
export class NotReadyError extends Error {
  constructor() {
    super("the attester is still re-reading its marks from Base after a restart; try again in a minute");
  }
}

export interface ReportDeps {
  base: BaseReader;
  store: Store;
  validator: string;
  publicUrl: string;
  chainId: number;
  /** True while the attester is rebuilding its records from Base after a restart. */
  recovering?: () => boolean;
}

/** Builds the report from live Base state plus the evidence we published. Returns null if the agent does not exist. */
export async function buildReport(erc8004Id: number, d: ReportDeps): Promise<AgentReport | null> {
  const [owner, uri, mark] = await Promise.all([
    d.base.ownerOf(erc8004Id),
    d.base.tokenURI(erc8004Id),
    d.base.activeMark(erc8004Id, d.validator),
  ]);
  if (!owner) return null;
  const reg = await readRegistration(uri);
  const agent = { erc8004Id, ...reg, owner, chainName: "Base Sepolia" as const, chainId: d.chainId };

  // The same rule QuorrelGate applies on chain: a live mark issued to the key that still owns the agent.
  const held = d.store.holderOf(erc8004Id);
  const answerable = mark !== null && mark.boundKey === owner;
  // Our record must describe the very mark that is live on chain; otherwise we cannot show its evidence honestly.
  const ev: Evidence | undefined = held ? d.store.state.evidence[held.evidenceHash] : undefined;
  const matches = answerable && held !== undefined && ev !== undefined && BigInt(held.feedbackIndex) === mark!.index;
  if (answerable && !matches) {
    // Never report "not answerable" for an agent the chain says is answerable.
    if (d.recovering?.() !== false) throw new NotReadyError();
    console.error(JSON.stringify({ at: new Date().toISOString(), note: "live mark without a matching record", erc8004Id }));
    throw new NotReadyError();
  }
  if (matches && held && ev) {
    return {
      status: "answerable",
      agent,
      concordium: { badge: ev.concordium.badge, tokenId: ev.concordium.tokenId, ownerAccount: ev.concordium.ownerAccount },
      marks: {
        owner: { fleetSize: ev.marks.fleetSize },
        verifiedBy: { idpId: ev.marks.idp.id, name: ev.marks.idp.name, short: shortIdp(ev.marks.idp.name) },
        traceable: { guardianIds: ev.marks.guardians, threshold: ev.marks.threshold },
        validTo: { yearMonth: `${ev.marks.validTo.slice(0, 4)}-${ev.marks.validTo.slice(4, 6)}` },
      },
      base: { feedbackTx: held.txHash, feedbackIndex: Number(held.feedbackIndex), writtenAt: held.markedAt },
      evidence: { uri: `${d.publicUrl}/evidence/${held.evidenceHash}.json`, sha256: held.evidenceHash },
      sample: false,
    };
  }

  const last = d.store.lastRevocationOf(erc8004Id);
  if (!answerable && last) {
    const ev = d.store.state.evidence[last.evidenceHash];
    return {
      status: "revoked",
      agent,
      concordium: ev ? { badge: ev.concordium.badge, tokenId: ev.concordium.tokenId, ownerAccount: ev.concordium.ownerAccount } : undefined,
      revocation: { reasons: last.reasons, baseTx: last.revokeTx, at: last.at },
      evidence: ev ? { uri: `${d.publicUrl}/evidence/${last.evidenceHash}.json`, sha256: last.evidenceHash } : undefined,
      sample: false,
    };
  }
  return { status: "not_answerable", agent, sample: false };
}
