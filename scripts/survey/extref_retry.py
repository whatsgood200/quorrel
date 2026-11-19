# Retry failed reads slowly until done, then summarise. Usage: python extref_retry.py <net> [workers]
import json, sys, time, collections, concurrent.futures as cf
sys.argv += ["2"] if len(sys.argv) < 3 else []
net, workers = sys.argv[1], int(sys.argv[2])
import importlib.util
spec = importlib.util.spec_from_file_location("x", "extref.py")
src = open("extref.py").read().split("ids = [")[0]  # reuse agent_of without re-running the scan
ns = {}; exec(src.replace("net = sys.argv[1]", f"net = {net!r}"), ns)
agent_of = ns["agent_of"]
try:
    res = json.load(open(net + "-onchain.json"))
except FileNotFoundError:
    res = [{"error": "unread", "token_id_u64": a["token_id"]} for a in json.load(open(net + ".json"))]
ids = [a["token_id"] for a in json.load(open(net + ".json"))]
for rnd in range(6):
    todo = [i for i, r in enumerate(res) if "error" in r]
    if not todo: break
    with cf.ThreadPoolExecutor(workers) as ex:
        for i, r in zip(todo, ex.map(lambda i: agent_of(ids[i]), todo)):
            res[i] = r
    json.dump(res, open(net + "-onchain.json", "w"))
    time.sleep(3)
errs = [r for r in res if "error" in r]
ext = [r for r in res if r.get("external_reference")]
kinds = collections.Counter((r["external_reference"].get("key") or {}).get("namespace", "?").split(":")[0] for r in ext)
evm = collections.Counter((r["external_reference"].get("key") or {}).get("namespace") for r in ext if ((r["external_reference"].get("key") or {}).get("namespace") or "").startswith("eip155"))
print(net, "read", len(res) - len(errs), "of", len(res), "| unreadable", len(errs), "| with link:", len(ext), "| owners with links:", len({r['owner_account'] for r in ext}))
print(" by family:", dict(kinds)); print(" evm namespaces:", dict(evm))
print(" active:", sum(r.get("status") == "Active" for r in ext), "| first:", min((r.get("registered_at","") for r in ext), default=None))
