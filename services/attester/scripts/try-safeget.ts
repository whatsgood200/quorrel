// Manual check of safeGet against live URLs. Run: npx tsx scripts/try-safeget.ts
import { safeGet } from "../src/sources/safeFetch.js";

const tries: [string, string][] = [
  ["real agent card", "https://registry-testnet.modernmiracle.org/agents/1300/.well-known/agent-card.json"],
  ["redirect is refused", "https://httpbin.org/redirect-to?url=https%3A%2F%2Fexample.com%2F&status_code=302"],
  ["oversized body is refused", "https://speed.cloudflare.com/__down?bytes=400000"],
  ["plain http is refused", "http://example.com/"],
  ["metadata IP is refused", "https://169.254.169.254/latest/meta-data"],
];

for (const [name, url] of tries) {
  const t0 = Date.now();
  try {
    const b = await safeGet(url, 256 * 1024);
    console.log(`OK       ${name}: ${b.length} bytes in ${Date.now() - t0} ms`);
  } catch (e) {
    console.log(`REFUSED  ${name}: ${(e as Error).message} (${Date.now() - t0} ms)`);
  }
}
