import { lookup as dnsLookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import ipaddr from "ipaddr.js";
import { Agent, request } from "undici";

/**
 * Fetches an attacker-chosen URL (an agent card) without letting it reach our own network.
 * - https only, default port only, no credentials in the URL
 * - every DNS answer must be public unicast; the connection is pinned to the address we checked (no DNS rebinding)
 * - no redirects, a hard timeout and a byte cap
 */
export const CARD_TIMEOUT_MS = 8000;

export class FetchRefused extends Error {}

/** True only for ordinary public unicast addresses. Mapped and NAT64 IPv6 forms are judged by their IPv4 part. */
export function isPublicAddress(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return false;
  let addr = ipaddr.parse(ip);
  if (addr.kind() === "ipv6") {
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) addr = v6.toIPv4Address();
    else if (v6.range() === "rfc6052" || v6.range() === "6to4" || v6.range() === "teredo") return false;
  }
  return addr.range() === "unicast";
}

export function checkUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchRefused("not a URL");
  }
  if (url.protocol !== "https:") throw new FetchRefused("only https is allowed");
  if (url.port !== "" && url.port !== "443") throw new FetchRefused("only the default https port is allowed");
  if (url.username || url.password) throw new FetchRefused("credentials in URL are not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(host) && !isPublicAddress(host)) throw new FetchRefused("address is not public");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new FetchRefused("local hostname");
  return url;
}

type Resolver = (host: string) => Promise<LookupAddress[]>;
const defaultResolver: Resolver = (host) => dnsLookup(host, { all: true, verbatim: true });

/** Resolves and validates every address, then returns the first one; refuses if any answer is non-public. */
export async function resolvePublic(host: string, resolve: Resolver = defaultResolver): Promise<LookupAddress> {
  if (ipaddr.isValid(host)) {
    if (!isPublicAddress(host)) throw new FetchRefused("address is not public");
    return { address: host, family: ipaddr.parse(host).kind() === "ipv6" ? 6 : 4 };
  }
  const answers = await resolve(host).catch(() => {
    throw new FetchRefused("DNS lookup failed");
  });
  if (answers.length === 0) throw new FetchRefused("no DNS answers");
  // Refuse if any answer is private: a mixed answer set is a rebinding setup.
  for (const a of answers) if (!isPublicAddress(a.address)) throw new FetchRefused(`resolves to a non-public address (${a.address})`);
  return answers[0];
}

/** GET a URL under all the rules above and return at most maxBytes of body. One deadline covers DNS, connect and body. */
export async function safeGet(raw: string, maxBytes: number, resolve: Resolver = defaultResolver): Promise<Uint8Array> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FetchRefused(`no complete response within ${CARD_TIMEOUT_MS} ms`)), CARD_TIMEOUT_MS);
  });
  try {
    return await Promise.race([fetchUnderRules(raw, maxBytes, resolve), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUnderRules(raw: string, maxBytes: number, resolve: Resolver): Promise<Uint8Array> {
  const url = checkUrl(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const pinned = await resolvePublic(host, resolve);
  // The socket connects to the address we validated; TLS still verifies the certificate for the real hostname.
  const dispatcher = new Agent({
    connect: {
      lookup: (_h, _o, cb) => cb(null, [{ address: pinned.address, family: pinned.family }]),
      timeout: CARD_TIMEOUT_MS,
    },
    bodyTimeout: CARD_TIMEOUT_MS,
    headersTimeout: CARD_TIMEOUT_MS,
  });
  try {
    const res = await request(url, {
      method: "GET",
      dispatcher, // undici 7 request() never follows redirects (no redirect interceptor is installed)
      headers: { accept: "application/json", "user-agent": "quorrel-attester/1" },
      signal: AbortSignal.timeout(CARD_TIMEOUT_MS),
    });
    if (res.statusCode >= 300 && res.statusCode < 400) {
      await res.body.dump();
      throw new FetchRefused("redirects are not followed");
    }
    if (res.statusCode !== 200) {
      await res.body.dump();
      throw new FetchRefused(`HTTP ${res.statusCode}`);
    }
    const declared = Number(res.headers["content-length"] ?? 0);
    if (declared > maxBytes) {
      await res.body.dump();
      throw new FetchRefused(`body larger than ${maxBytes} bytes`);
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of res.body) {
      total += chunk.length;
      if (total > maxBytes) {
        res.body.destroy();
        throw new FetchRefused(`body larger than ${maxBytes} bytes`);
      }
      chunks.push(chunk);
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  } finally {
    // destroy, not close: close() waits for in-flight sockets, which is exactly what a slow attacker controls.
    void dispatcher.destroy().catch(() => undefined);
  }
}
