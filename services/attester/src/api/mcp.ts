import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import type { AgentReport } from "./report.js";

export interface McpDeps {
  report: (erc8004Id: number) => Promise<AgentReport | null>;
  marks: () => { erc8004AgentId: number; badge: string | null; markedAt: string; txHash: string }[];
  /** Public base URL of this attester, for the paid endpoint's address. */
  publicUrl: string;
  paymentsConfigured: boolean;
  priceMicroCcd: bigint;
  /** Address of the deployed QuorrelGate on Base Sepolia, once deployed. */
  gate: string | null;
}

const agentId = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).describe("ERC-8004 agent id on Base Sepolia (IdentityRegistry 0x8004A818…)");

/** Plain verdict an agent can act on, plus the fields that justify it. Never includes personal data (there is none). */
export function verdict(r: AgentReport) {
  return {
    erc8004Id: r.agent.erc8004Id,
    answerable: r.status === "answerable",
    status: r.status,
    name: r.agent.name,
    owner: r.agent.owner,
    concordium: r.concordium ?? null,
    marks: r.marks
      ? {
          ownerRunsAgents: r.marks.owner.fleetSize,
          verifiedBy: r.marks.verifiedBy.name,
          traceable: `${r.marks.traceable.threshold} of ${r.marks.traceable.guardianIds.length} privacy guardians with a court order`,
          credentialValidTo: r.marks.validTo.yearMonth,
        }
      : null,
    markTx: r.base?.feedbackTx ?? null,
    revocation: r.revocation ?? null,
    evidence: r.evidence ?? null,
  };
}

function build(d: McpDeps): McpServer {
  const server = new McpServer(
    { name: "quorrel", version: "0.1.0" },
    {
      instructions:
        "Quorrel tells you whether a verified, answerable person stands behind an ERC-8004 agent on Base Sepolia, " +
        "backed by a Concordium identity. Call check_agent before paying, hiring or trusting another agent. " +
        "The same verdict is enforced on chain by QuorrelGate.isAnswerable(agentId).",
    },
  );
  const text = (o: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(o, null, 2) }] });
  const readOnly = { readOnlyHint: true, openWorldHint: true, idempotentHint: true };

  server.registerTool(
    "check_agent",
    {
      title: "Check an agent",
      description:
        "Free. Whether an ERC-8004 agent on Base Sepolia carries a live Quorrel mark: a verified Concordium identity is bound to the key that owns it. " +
        "Returns answerable true or false, who verified the owner, how many agents the owner runs, the mark's Base transaction and its evidence. Cached up to 30 s.",
      inputSchema: { agent_id: agentId },
      annotations: readOnly,
    },
    async ({ agent_id }) => {
      const r = await d.report(agent_id);
      if (!r) return { ...text({ error: `no ERC-8004 agent ${agent_id} on Base Sepolia` }), isError: true };
      return text(verdict(r));
    },
  );

  server.registerTool(
    "deep_check",
    {
      title: "Deep check (paid, x402)",
      description:
        "How to buy a live re-verification of an agent against Concordium right now (CIS-8 binding, registry status, identity credential), paid in CCD over x402. " +
        "Returns the paid endpoint and its terms; call it with an x402 client that supports Concordium. This tool does not pay or charge anything itself.",
      inputSchema: { agent_id: agentId },
      annotations: readOnly,
    },
    async ({ agent_id }) =>
      text({
        available: d.paymentsConfigured,
        endpoint: `${d.publicUrl}/v1/deep-check/${agent_id}`,
        method: "GET",
        protocol: "x402 v2, scheme exact",
        network: "ccd:4221332d34e1694168c2a0c0b3fd0f27 (Concordium testnet)",
        price: `${Number(d.priceMicroCcd) / 1e6} CCD`,
        note: d.paymentsConfigured
          ? "An unpaid GET answers 402 with a PAYMENT-REQUIRED header; pay with @x402/concordium and repeat the request."
          : "Payments are not configured on this attester yet; the endpoint answers 503. check_agent is free and always available.",
      }),
  );

  server.registerTool(
    "list_marks",
    {
      title: "List marked agents",
      description: "Free. Every ERC-8004 agent on Base Sepolia that currently carries a Quorrel mark, with its Concordium badge and the Base transaction.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => text({ gate: d.gate, marks: d.marks().slice(0, 500) }),
  );

  return server;
}

/** Stateless Streamable HTTP endpoint: a fresh server and transport per request, JSON responses, nothing kept between calls. */
export async function handleMcp(req: Request, d: McpDeps): Promise<Response> {
  const server = build(d);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    void server.close();
  }
}
