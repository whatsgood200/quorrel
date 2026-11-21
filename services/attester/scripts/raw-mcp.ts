// Prints raw MCP responses for one testnet agent, to pin the response shapes the registry client validates.
// Usage: npx tsx scripts/raw-mcp.ts <tokenId>
const call = async (name: string, args: Record<string, unknown>): Promise<string> => {
  const r = await fetch("https://agent-registry-mcp.concordium.com/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { network: "testnet", ...args } } }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await r.json()) as { result: { content: { text: string }[] } };
  return body.result.content[0].text;
};

const tokenId = Number(process.argv[2] ?? 1258);
const agent = JSON.parse(await call("agent_of", { token_id: tokenId }));
console.log("owner_of_key:", (await call("owner_of_key", { external_key: agent.external_reference.key })).slice(0, 600));
console.log("agents_by_owner:", (await call("agents_by_owner", { owner_account: agent.owner_account, limit: 2 })).slice(0, 400));
