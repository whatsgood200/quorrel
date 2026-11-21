#!/usr/bin/env bash
# Full mark lifecycle against the real ERC-8004 registries, on a local Anvil fork of Base Sepolia.
# Uses Anvil's public development keys, which only work on a local fork. Run from contracts/:
#   anvil --fork-url https://sepolia.base.org --port 8546      (in another terminal)
#   bash script/rehearse-lifecycle.sh
set -uo pipefail
R=${RPC:-http://127.0.0.1:8546}
# A fork reports chain id 84532, so forge would save these runs as if they were real Base Sepolia deployments.
trap 'rm -rf broadcast/Deploy.s.sol/84532 broadcast/PostJobs.s.sol/84532' EXIT
DEV=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80     # deployer and "stranger"
VAL=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d     # Quorrel validator
AGENT=0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a   # agent key (owns the ERC-8004 agent)
VAL_ADDR=$(cast wallet address $VAL); AK=$(cast wallet address $AGENT | tr 'A-F' 'a-f')
ID=0x8004A818BFB912233c491871b3d84c89A494BD9e; REP=0x8004B663056A597Dffe9eCcC1965A193B7388713
H=0x$(printf '%064d' 0); FB='giveFeedback(uint256,int128,uint8,string,string,string,string,bytes32)'

st() { local out; out=$(cast send "$@" --rpc-url "$R" --json 2>&1); if echo "$out" | grep -q '"status":"0x1"'; then echo ok; else echo REFUSED; fi; }

out=$(VALIDATOR_ADDRESS=$VAL_ADDR forge script script/Deploy.s.sol --rpc-url "$R" --private-key $DEV --broadcast 2>&1)
GATE=$(echo "$out" | grep -oE 'QuorrelGate 0x[0-9a-fA-F]{40}' | head -1 | cut -d' ' -f2)
BOARD=$(echo "$out" | grep -oE 'BountyBoard 0x[0-9a-fA-F]{40}' | head -1 | cut -d' ' -f2)
ans() { cast call "$GATE" 'isAnswerable(uint256)(bool)' "$AID" --rpc-url "$R"; }
echo "deployed gate $GATE board $BOARD"
BOARD=$BOARD forge script script/PostJobs.s.sol --rpc-url "$R" --private-key $DEV --broadcast >/dev/null 2>&1
st $ID 'register()' --private-key $AGENT >/dev/null
AID=$(cast logs --from-block latest --address $ID "Transfer(address,address,uint256)" --rpc-url "$R" --json | python -I -c "import sys,json;print(int(json.load(sys.stdin)[-1]['topics'][3],16))")
echo "agent $AID registered by $AK"

echo "claim before any mark (expect REFUSED):        $(st $BOARD 'claim(uint256,uint256)' 0 $AID --private-key $AGENT)"
echo "stranger forges the tag (expect ok, gate false): $(st $REP "$FB" $AID 100 0 quorrel/answerable $AK '' '' $H --private-key $DEV) answerable=$(ans)"
echo "owner marks own agent (expect REFUSED):        $(st $REP "$FB" $AID 100 0 quorrel/answerable $AK '' '' $H --private-key $AGENT)"
echo "validator marks (expect ok, gate true):        $(st $REP "$FB" $AID 100 0 quorrel/answerable $AK '' 'data:application/json;base64,e30=' $H --private-key $VAL) answerable=$(ans)"
echo "stranger claims with it (expect REFUSED):      $(st $BOARD 'claim(uint256,uint256)' 0 $AID --private-key $DEV)"
echo "owner claims job 0 (expect ok):                $(st $BOARD 'claim(uint256,uint256)' 0 $AID --private-key $AGENT)"
echo "double claim (expect REFUSED):                 $(st $BOARD 'claim(uint256,uint256)' 0 $AID --private-key $AGENT)"
IDX=$(cast call $REP 'getLastIndex(uint256,address)(uint64)' $AID $VAL_ADDR --rpc-url "$R")
echo "validator revokes (expect ok, gate false):     $(st $REP 'revokeFeedback(uint256,uint64)' $AID $IDX --private-key $VAL) answerable=$(ans)"
echo "claim after revoke (expect REFUSED):           $(st $BOARD 'claim(uint256,uint256)' 1 $AID --private-key $AGENT)"
