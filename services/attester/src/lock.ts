/**
 * Runs one task per key at a time; later callers wait for the running one. Reconcile goes through this so the
 * poll loop, the sweep and the revoke demo can never write two marks (or two revocations) for one agent at once.
 */
export function keyedLock() {
  const tails = new Map<string, Promise<unknown>>();
  return async function withLock<T>(key: string | number, task: () => Promise<T>): Promise<T> {
    const k = String(key);
    const prev = tails.get(k) ?? Promise.resolve();
    const run = prev.then(task, task);
    const tail = run.catch(() => undefined);
    tails.set(k, tail);
    try {
      return await run;
    } finally {
      if (tails.get(k) === tail) tails.delete(k);
    }
  };
}
