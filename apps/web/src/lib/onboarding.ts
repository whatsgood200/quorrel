import type { EvmAgent, IssueStep } from "./domain";
import type { AppError } from "./result";

// The operator flow as an explicit state machine. Each phase allows only the events that make sense in it.
export type Phase =
  | "connect"
  | "pick"
  | "sign"
  | "bind"
  | "register"
  | "issue"
  | "done";

export interface OnboardingState {
  phase: Phase;
  busy: boolean;
  error: AppError | null;
  agent: EvmAgent | null;
  bytes: { hex: string; byteLength: number } | null;
  signature: string | null;
  bindTx: string | null;
  registerTx: string | null;
  badge: string | null;
  reached: IssueStep | null;
  baseTx: string | null;
}

export type OnboardingEvent =
  | { type: "WALLETS_READY" }
  | { type: "PICK"; agent: EvmAgent; bytes: { hex: string; byteLength: number } }
  | { type: "START" }
  | { type: "FAIL"; error: AppError }
  | { type: "SIGNED"; signature: string }
  | { type: "BOUND"; tx: string }
  | { type: "REGISTERED"; tx: string; badge: string }
  | { type: "PROGRESS"; step: IssueStep }
  | { type: "ISSUED"; baseTx: string }
  | { type: "RESET" };

export const initialOnboarding: OnboardingState = {
  phase: "connect",
  busy: false,
  error: null,
  agent: null,
  bytes: null,
  signature: null,
  bindTx: null,
  registerTx: null,
  badge: null,
  reached: null,
  baseTx: null,
};

export function onboardingReducer(s: OnboardingState, e: OnboardingEvent): OnboardingState {
  switch (e.type) {
    case "RESET":
      return initialOnboarding;
    case "START":
      return { ...s, busy: true, error: null };
    case "FAIL":
      // A failure never advances the phase: the user retries the same step.
      return { ...s, busy: false, error: e.error };
    case "WALLETS_READY":
      return s.phase === "connect" ? { ...s, phase: "pick", error: null } : s;
    case "PICK":
      return s.phase === "pick" ? { ...s, phase: "sign", busy: false, error: null, agent: e.agent, bytes: e.bytes } : s;
    case "SIGNED":
      return s.phase === "sign" ? { ...s, phase: "bind", busy: false, signature: e.signature } : s;
    case "BOUND":
      return s.phase === "bind" ? { ...s, phase: "register", busy: false, bindTx: e.tx } : s;
    case "REGISTERED":
      return s.phase === "register" ? { ...s, phase: "issue", busy: true, registerTx: e.tx, badge: e.badge } : s;
    case "PROGRESS":
      return s.phase === "issue" ? { ...s, reached: e.step } : s;
    case "ISSUED":
      return s.phase === "issue" ? { ...s, phase: "done", busy: false, baseTx: e.baseTx } : s;
  }
}

export const PHASE_ORDER: Phase[] = ["connect", "pick", "sign", "bind", "register", "issue", "done"];
export const isPast = (current: Phase, step: Phase) => PHASE_ORDER.indexOf(current) > PHASE_ORDER.indexOf(step);
