import json,urllib.request,sys,time
B="https://agent-registry-indexer.concordium.com/agents?network=%s&limit=%d&offset=%d"
net=sys.argv[1];out=[];off=0;lim=500
while True:
    d=json.load(urllib.request.urlopen(B%(net,lim,off),timeout=60))
    a=d["agents"];out+=a
    if not a or len(out)>=d["total"]:break
    off+=len(a);time.sleep(0.3)
json.dump(out,open(net+".json","w"));print(net,len(out),d["total"])
