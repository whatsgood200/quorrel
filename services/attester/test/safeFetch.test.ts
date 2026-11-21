import { describe, expect, it } from "vitest";
import { checkUrl, FetchRefused, isPublicAddress, resolvePublic, safeGet } from "../src/sources/safeFetch.js";

describe("isPublicAddress (SSRF guard)", () => {
  const blocked = [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", // cloud metadata
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:169.254.169.254", // IPv4-mapped forms of blocked addresses
    "64:ff9b::7f00:1", // NAT64 wrapping 127.0.0.1
    "2002:7f00:1::", // 6to4 wrapping 127.0.0.1
    "not-an-ip",
  ];
  for (const ip of blocked) it(`blocks ${ip}`, () => expect(isPublicAddress(ip)).toBe(false));
  for (const ip of ["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111", "::ffff:1.1.1.1"]) {
    it(`allows public ${ip}`, () => expect(isPublicAddress(ip)).toBe(true));
  }
});

describe("checkUrl", () => {
  const refused = [
    "http://example.com/card.json",
    "https://example.com:8443/card.json",
    "https://user:pw@example.com/card.json",
    "https://127.0.0.1/card.json",
    "https://[::1]/card.json",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/card.json",
    "https://printer.local/card.json",
    "file:///etc/passwd",
    "gopher://example.com",
    "not a url",
  ];
  for (const u of refused) it(`refuses ${u}`, () => expect(() => checkUrl(u)).toThrow(FetchRefused));
  it("accepts a plain https URL", () => expect(checkUrl("https://example.com/.well-known/agent-card.json").hostname).toBe("example.com"));
});

describe("resolvePublic (DNS rebinding)", () => {
  const fake = (addrs: string[]) => async () => addrs.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  it("refuses a name that resolves to a private address", async () => {
    await expect(resolvePublic("evil.example", fake(["10.0.0.5"]))).rejects.toThrow(FetchRefused);
  });
  it("refuses a mixed answer set (public plus private)", async () => {
    await expect(resolvePublic("evil.example", fake(["93.184.216.34", "127.0.0.1"]))).rejects.toThrow(/non-public/);
  });
  it("refuses an empty answer", async () => {
    await expect(resolvePublic("evil.example", fake([]))).rejects.toThrow(FetchRefused);
  });
  it("returns the validated public address to pin the connection to", async () => {
    const a = await resolvePublic("ok.example", fake(["93.184.216.34"]));
    expect(a.address).toBe("93.184.216.34");
  });
  it("safeGet never connects when DNS points inside", async () => {
    await expect(safeGet("https://evil.example/card.json", 1024, fake(["169.254.169.254"]))).rejects.toThrow(FetchRefused);
  });
});
