// Lets the mock reproduce every state on demand: append ?sim=<name> to any URL.
export type Scenario = "none" | "reject" | "wrongnet" | "nowallet" | "revert" | "slow" | "empty";
const KEY = "quorrel.sim";
const VALID: Scenario[] = ["none", "reject", "wrongnet", "nowallet", "revert", "slow", "empty"];

export function readScenario(): Scenario {
  if (typeof window === "undefined") return "none";
  const fromUrl = new URLSearchParams(window.location.search).get("sim") as Scenario | null;
  try {
    if (fromUrl && VALID.includes(fromUrl)) sessionStorage.setItem(KEY, fromUrl);
    const stored = sessionStorage.getItem(KEY) as Scenario | null;
    return stored && VALID.includes(stored) ? stored : "none";
  } catch {
    return fromUrl && VALID.includes(fromUrl) ? fromUrl : "none";
  }
}

export function delay(base: number): Promise<void> {
  // Latency is simulated only in the browser; server prerendering must stay deterministic.
  if (typeof window === "undefined") return Promise.resolve();
  const factor = readScenario() === "slow" ? 4 : 1;
  const jitter = Math.random() * base * 0.3;
  return new Promise((r) => setTimeout(r, (base + jitter) * factor));
}
