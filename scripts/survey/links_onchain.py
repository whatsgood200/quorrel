"""Count cross-chain key links from chain state (MCP agent_of), resumably.

The indexer's /agents records omit external_reference, so link counts must come from the chain.
Usage: python -I links_onchain.py <network> [max_seconds]
Reads <network>.json (from pull.py), writes <network>-onchain.json after every batch, prints a summary when done.
"""
import collections
import concurrent.futures as cf
import json
import sys
import time
import urllib.request

NET = sys.argv[1]
BUDGET = float(sys.argv[2]) if len(sys.argv) > 2 else 500.0
MCP = "https://agent-registry-mcp.concordium.com/mcp"
OUT = f"{NET}-onchain.json"
BATCH = 200
WORKERS = 4


def agent_of(token_id):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                       "params": {"name": "agent_of", "arguments": {"network": NET, "token_id": token_id}}}).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(MCP, body, {"content-type": "application/json", "accept": "application/json, text/event-stream"})
            d = json.load(urllib.request.urlopen(req, timeout=30))
            r = d.get("result", {})
            if r.get("isError"):
                raise RuntimeError(r["content"][0]["text"][:120])
            return json.loads(r["content"][0]["text"])
        except Exception as e:  # noqa: BLE001 - retried, then recorded
            last = str(e)[:120]
            time.sleep(1.5 * (attempt + 1))
    return {"error": last, "token_id_u64": token_id}


ids = [a["token_id"] for a in json.load(open(f"{NET}.json"))]
try:
    done = {r.get("token_id_u64", int(r.get("token_id", -1))): r for r in json.load(open(OUT))}
except (FileNotFoundError, ValueError):
    done = {}

start = time.time()
todo = [i for i in ids if i not in done or "error" in done[i]]
while todo and time.time() - start < BUDGET:
    batch, todo = todo[:BATCH], todo[BATCH:]
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for tid, r in zip(batch, ex.map(agent_of, batch)):
            r.setdefault("token_id_u64", tid)
            done[tid] = r
    json.dump(list(done.values()), open(OUT, "w"))

res = [done[i] for i in ids if i in done]
errs = [r for r in res if "error" in r]
remaining = len(ids) - (len(res) - len(errs))
ext = [r for r in res if r.get("external_reference")]
fam = collections.Counter(((r["external_reference"].get("key") or {}).get("namespace") or "?").split(":")[0] for r in ext)
evm = collections.Counter((r["external_reference"].get("key") or {}).get("namespace") for r in ext
                          if ((r["external_reference"].get("key") or {}).get("namespace") or "").startswith("eip155"))
print(f"{NET}: read {len(res) - len(errs)} of {len(ids)} | remaining {remaining} | linked {len(ext)} "
      f"| owners with links {len({r['owner_account'] for r in ext})}")
print(" by family:", dict(fam))
print(" evm namespaces:", dict(evm))
print(" DONE" if remaining == 0 else " INCOMPLETE: run again to resume")
