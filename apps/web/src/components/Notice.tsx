import type { AppError } from "@/lib/result";
import { explorer } from "@/lib/format";

type Kind = "info" | "error" | "success" | "pending";

export function Notice({ kind = "info", title, children }: { kind?: Kind; title?: string; children?: React.ReactNode }) {
  return (
    <div className={kind === "info" ? "notice" : `notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {title && <strong>{title}</strong>}
      {children}
    </div>
  );
}

const TITLES: Record<AppError["code"], string> = {
  NO_WALLET: "Wallet not found",
  WALLET_BUSY: "Your wallet is waiting for you",
  NOT_CONNECTED: "Connect this account in your wallet",
  USER_REJECTED: "Request declined",
  WRONG_NETWORK: "Wrong network",
  REVERTED: "Transaction refused",
  NOT_FOUND: "Not found",
  NETWORK: "Network unavailable",
  INVALID_INPUT: "Check the input",
};

/** Renders any adapter error in one consistent way, with the failed transaction when there is one. */
export function ErrorNotice({ error }: { error: AppError }) {
  const evm = error.tx?.startsWith("0x");
  return (
    <Notice kind="error" title={TITLES[error.code]}>
      {error.message}
      {error.tx && (
        <>
          {" "}
          <a href={evm ? explorer.baseTx(error.tx) : explorer.concordiumTx(error.tx)}>See the refused transaction</a>.
        </>
      )}
    </Notice>
  );
}
