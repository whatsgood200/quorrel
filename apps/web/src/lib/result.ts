// One result shape for every adapter call, so every screen handles failure the same way.
export type ErrorCode =
  | "NO_WALLET"
  | "WALLET_BUSY"
  | "NOT_CONNECTED"
  | "USER_REJECTED"
  | "WRONG_NETWORK"
  | "REVERTED"
  | "NOT_FOUND"
  | "NETWORK"
  | "INVALID_INPUT";

export interface AppError {
  code: ErrorCode;
  message: string;
  /** Present when a transaction was mined or finalized and then failed. */
  tx?: string;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: ErrorCode, message: string, tx?: string): Result<never> => ({
  ok: false,
  error: { code, message, tx },
});
