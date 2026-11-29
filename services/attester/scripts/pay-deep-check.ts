// Pays for one Quorrel deep check over x402, in CCD on Concordium testnet, and prints the result.
// The payer's key is read from a file on this machine and is never printed. Run from services/attester:
//
//   pnpm exec tsx scripts/pay-deep-check.ts <payer account address> [agent id]
//
// It then asks for the payer's 64-character hex private key at a hidden prompt (nothing is echoed, saved or printed).
// Optionally pass --key-file <path> instead: Concordium Wallet for Web's export (its first "signKey") or a file holding
// just the hex key. The payer pays 10 CCD to Quorrel's payment account; Quorrel's facilitator pays the fee.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { AccountAddress, buildBasicAccountSigner } from "@concordium/web-sdk";
import { CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { x402Client, x402HTTPClient } from "@x402/core/client";

const args = process.argv.slice(2);
const fileFlag = args.indexOf("--key-file");
const keyFile = fileFlag >= 0 ? args.splice(fileFlag, 2)[1] : undefined;
const [account, agentArg] = args;
if (!account) {
  console.error("usage: pnpm exec tsx scripts/pay-deep-check.ts <payer account> [agent id] [--key-file <path>]");
  process.exit(1);
}
const agent = agentArg ?? "10961";
if (!/^[0-9]{1,15}$/.test(agent)) throw new Error("agent id must be a number");

/** Reads a line without echoing it, like a password prompt. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    // Echo only the question itself; everything typed after it stays hidden. (Writing the question before readline
    // starts does not work on Windows terminals, which clear the line when input begins.)
    out._writeToOutput = (str: string) => {
      if (str.includes(question)) out.output.write(question);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const raw = (keyFile ? readFileSync(keyFile, "utf8") : await askHidden("Payer's private key (hidden, not saved): ")).trim().replace(/^0x/, "");
const signKey = /^[0-9a-fA-F]{64}$/.test(raw) ? raw : /"signKey"\s*:\s*"([0-9a-fA-F]{64})"/.exec(raw)?.[1];
if (!signKey) throw new Error(`that is not a 64-character hex key (got ${raw.length} characters); the key itself is not shown`);

// x402 clients only pay default assets unless told otherwise; on Concordium the default is USDR, so CCD is allowed
// explicitly here, capped at exactly the deep-check price (10 CCD = 10,000,000 micro-CCD). It can never pay more.
const client = x402Client.fromConfig({
  schemes: [
    {
      network: CONCORDIUM_TESTNET_CAIP2,
      client: new ExactConcordiumScheme({ accountAddress: AccountAddress.fromBase58(account), signer: buildBasicAccountSigner(signKey) }),
    },
  ],
  spendControls: {
    maxAmountPerPayment: false,
    allowedAssets: [{ network: CONCORDIUM_TESTNET_CAIP2, asset: "CCD", maxAmountPerPayment: "10000000" }],
  },
});
const http = new x402HTTPClient(client);
const url = `https://quorrel-attester.onrender.com/v1/deep-check/${agent}`;

const first = await fetch(url, { signal: AbortSignal.timeout(90_000) });
if (first.status !== 402) {
  console.error(`expected 402 Payment Required, got ${first.status}: ${(await first.text()).slice(0, 200)}`);
  process.exit(1);
}
const required = http.getPaymentRequiredResponse((h) => first.headers.get(h), await first.json().catch(() => undefined));
const offer = required.accepts[0];
console.log(`Price: ${Number(offer.amount) / 1e6} CCD to ${offer.payTo} on ${offer.network}; fee paid by ${String(offer.extra?.feePayer)}`);

const payload = await http.createPaymentPayload(required);
const paid = await fetch(url, { headers: http.encodePaymentSignatureHeader(payload), signal: AbortSignal.timeout(180_000) });
const body = await paid.text();
console.log(`HTTP ${paid.status}`);
try {
  const settle = http.getPaymentSettleResponse((h) => paid.headers.get(h));
  console.log("Payment settled:", JSON.stringify(settle));
} catch {
  console.log("No settlement header in the response.");
}
console.log(body.slice(0, 1500));
