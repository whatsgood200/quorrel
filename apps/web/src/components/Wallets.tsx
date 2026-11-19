"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { adapter } from "@/lib/adapters";
import type { WalletConnection } from "@/lib/domain";
import type { AppError } from "@/lib/result";

interface WalletState {
  evm: WalletConnection | null;
  ccd: WalletConnection | null;
  connecting: "evm" | "ccd" | null;
  error: AppError | null;
  connectEvm: () => Promise<boolean>;
  connectCcd: () => Promise<boolean>;
}

const Ctx = createContext<WalletState | null>(null);

/** Holds both wallet connections across pages so the operator connects once. */
export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [evm, setEvm] = useState<WalletConnection | null>(null);
  const [ccd, setCcd] = useState<WalletConnection | null>(null);
  const [connecting, setConnecting] = useState<"evm" | "ccd" | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const connectEvm = useCallback(async () => {
    setConnecting("evm");
    setError(null);
    const r = await adapter.connectEvm();
    setConnecting(null);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setEvm(r.data);
    return true;
  }, []);

  const connectCcd = useCallback(async () => {
    setConnecting("ccd");
    setError(null);
    const r = await adapter.connectConcordium();
    setConnecting(null);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setCcd(r.data);
    return true;
  }, []);

  const value = useMemo(
    () => ({ evm, ccd, connecting, error, connectEvm, connectCcd }),
    [evm, ccd, connecting, error, connectEvm, connectCcd],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallets(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallets must be used inside WalletProvider");
  return v;
}
