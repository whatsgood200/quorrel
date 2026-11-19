#!/bin/sh
# usage: mcp.sh <tool> '<json args>'
curl -s -m 60 -H Content-Type:application/json -H 'Accept:application/json,text/event-stream' -d "{\"jsonrpc\":\"2.0\",\"id\":9,\"method\":\"tools/call\",\"params\":{\"name\":\"$1\",\"arguments\":$2}}" https://agent-registry-mcp.concordium.com/mcp | python -I -c "import sys,json;d=json.load(sys.stdin);r=d.get('result') or d;c=r.get('content') if isinstance(r,dict) else None;print(c[0]['text'] if c else json.dumps(r))"
