export function shortHash(h: string, head = 6, tail = 4): string {
  if (h.length <= head + tail + 1) return h;
  return `${h.slice(0, head)}…${h.slice(-tail)}`;
}

export function monthYear(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function dateUtc(iso: string): string {
  return (
    new Date(iso).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }) + " UTC"
  );
}

export const explorer = {
  concordiumTx: (h: string) => `https://ccdexplorer.io/testnet/transaction/${h}`,
  baseTx: (h: string) => `https://sepolia.basescan.org/tx/${h}`,
  baseAddress: (a: string) => `https://sepolia.basescan.org/address/${a}`,
};
