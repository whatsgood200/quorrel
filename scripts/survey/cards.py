import json,random,hashlib,urllib.request,collections,concurrent.futures as cf,sys,ssl
net=sys.argv[1];n=int(sys.argv[2]);random.seed(7)
a=[x for x in json.load(open(net+".json")) if x.get("agent_uri") and x.get("status")=="Active"]
s=random.sample(a,min(n,len(a)))
def chk(x):
    try:
        r=urllib.request.urlopen(urllib.request.Request(x["agent_uri"],headers={"User-Agent":"registry-survey"}),timeout=12)
        b=r.read(2_000_000)
        ok=hashlib.sha256(b).hexdigest()==(x.get("metadata_hash_hex") or "").lower()
        try: j=json.loads(b); badge="concordium-badge" in json.dumps(j); x402=j.get("x402Support"); svc=[s.get("name") for s in j.get("services",[]) if isinstance(s,dict)]
        except Exception: badge=None;x402=None;svc=[]
        return ("match" if ok else "mismatch",badge,x402,tuple(svc))
    except Exception as e: return ("unreachable",None,None,())
with cf.ThreadPoolExecutor(24) as ex: res=list(ex.map(chk,s))
c=collections.Counter(r[0] for r in res);print(net,"sample",len(s),dict(c))
print(" badge ext in card:",collections.Counter(r[1] for r in res if r[0]!="unreachable"))
print(" x402Support:",collections.Counter(r[2] for r in res if r[0]!="unreachable"))
print(" services:",collections.Counter(n for r in res for n in r[3]).most_common(6))
