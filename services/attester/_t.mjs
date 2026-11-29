const call = async (name, args) => { const r = await (await fetch("https://agent-registry-mcp.concordium.com/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { network: "testnet", ...args } } }) })).json(); return r.result.content[0].text; };
const a = JSON.parse(await call("agent_of", { token_id: 1517 }));
console.log(JSON.stringify(a.external_reference ?? a, null, 1).slice(0, 800));
