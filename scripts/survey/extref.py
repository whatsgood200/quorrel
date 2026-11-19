# Re-measure cross-chain links from chain state (MCP agent_of), not from the indexer, which omits external_reference.
import json, sys, urllib.request, concurrent.futures as cf, collections, time
net = sys.argv[1]
agents = json.load(open(net + ".json"))
MCP = "https://agent-registry-mcp.concordium.com/mcp"
def agent_of(tid):
    body = json.dumps({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"agent_of","arguments":{"network":net,"token_id":tid}}}).encode()
    for attempt in range(5):
        try:
            req = urllib.request.Request(MCP, body, {"content-type":"application/json","accept":"application/json, text/event-stream"})
            d = json.load(urllib.request.urlopen(req, timeout=30))
            r = d.get("result", {})
            if r.get("isError"): return {"error": r["content"][0]["text"][:120]}
            return json.loads(r["content"][0]["text"])
        except Exception as e:
            time.sleep(1.5 * (attempt + 1))
    return {"error": "unreachable"}
ids = [a["token_id"] for a in agents]
with cf.ThreadPoolExecutor(8) as ex:
    res = list(ex.map(agent_of, ids))
json.dump(res, open(net + "-onchain.json", "w"))
errs = [r for r in res if "error" in r]
ext = [r for r in res if r.get("external_reference")]
ns = collections.Counter((r["external_reference"].get("kind"), (r["external_reference"].get("key") or {}).get("namespace")) for r in ext)
owners = collections.Counter(r["owner_account"] for r in ext)
print(net, "read", len(res), "errors", len(errs), "| with external_reference:", len(ext), "| by kind/namespace:", dict(ns), "| distinct owners:", len(owners))
print(" active with ext:", sum(1 for r in ext if r.get("status") == "Active"), "| sample errors:", [e["error"] for e in errs[:3]])
