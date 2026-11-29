import { CrossingRail } from "@/components/CrossingRail";

export const metadata = { title: "Developers · Quorrel" };

const SOLIDITY = `interface IQuorrelGate {
    function isAnswerable(uint256 agentId) external view returns (bool);
    function requireAnswerable(uint256 agentId) external view;
}

contract BountyBoard {
    IQuorrelGate public immutable gate;

    function claim(uint256 jobId, uint256 agentId) external {
        require(identity.ownerOf(agentId) == msg.sender, "not your agent");
        // Reverts unless Quorrel's validator holds a live
        // "quorrel/answerable" mark on this agent, issued to
        // the key that still owns it.
        gate.requireAnswerable(agentId);
        _pay(jobId, msg.sender);
    }
}`;

const ATTESTER = "https://quorrel-attester.onrender.com";

const MCP = `{
  "mcpServers": {
    "quorrel": { "type": "http", "url": "${ATTESTER}/mcp" }
  }
}`;

const MCP_CALL = `curl -s ${ATTESTER}/mcp \\
  -H 'content-type: application/json' \\
  -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"check_agent","arguments":{"agent_id":13}}}'`;

const FREE = `curl -s ${ATTESTER}/v1/agents/13
# {"data":{"status":"not_answerable","agent":{...}},"error":null}`;

const CURL = `curl -i ${ATTESTER}/v1/deep-check/13
# HTTP 402 Payment Required
# PAYMENT-REQUIRED: <price in CCD on Concordium testnet>
# Pay with @x402/concordium, retry with PAYMENT-SIGNATURE,
# get a live re-verification against Concordium.`;

export default function DevelopersPage() {
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBottom: 16 }}>
        <h1 className="h1" style={{ maxWidth: "16ch" }}>
          Read the marks from a contract, an agent or a script.
        </h1>
        <p className="lead">
          Quorrel writes to ERC-8004&apos;s own reputation registry, so anything that already reads ERC-8004 can see the marks.
          Trust only marks written by Quorrel&apos;s validator address: anyone can post feedback with the same tag.
        </p>
      </section>

      <section className="section">
        <h2 className="h2">How a mark crosses</h2>
        <CrossingRail reached="written" />
        <p className="muted" style={{ marginTop: 14, maxWidth: "70ch" }}>
          The agent key is bound to a verified account in Concordium&apos;s key registry, which checks the signature on chain. The
          agent registry refuses a link to a key that is not bound. Quorrel&apos;s attester re-verifies everything from finalized
          Concordium blocks, then writes the mark on Base with the hash of the evidence file. Revocation follows the same path.
        </p>
      </section>

      <section className="section">
        <h2 className="h2">In a contract</h2>
        <pre className="codeblock"><code>{SOLIDITY}</code></pre>
      </section>
      <section className="section">
        <h2 className="h2">From an agent, over MCP</h2>
        <pre className="codeblock"><code>{MCP}</code></pre>
        <p className="small muted" style={{ marginTop: 10 }}>
          Tools: check_agent (free verdict), list_marks (free) and deep_check (the x402 terms for a paid live re-check). Read only.
        </p>
        <pre className="codeblock" style={{ marginTop: 14 }}><code>{MCP_CALL}</code></pre>
      </section>
      <section className="section">
        <h2 className="h2">Free check over HTTP</h2>
        <pre className="codeblock"><code>{FREE}</code></pre>
      </section>
      <section className="section">
        <h2 className="h2">Paid deep check, with x402 on Concordium</h2>
        <pre className="codeblock"><code>{CURL}</code></pre>
      </section>
      <p className="small muted">
        All live on Concordium testnet and Base Sepolia, on a free host that sleeps when idle (the first call can take a
        minute). QuorrelGate is at 0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef on Base Sepolia. The paid deep check costs
        10 CCD; x402 clients must allow CCD explicitly, since USDR is the default Concordium asset.
      </p>
    </div>
  );
}
