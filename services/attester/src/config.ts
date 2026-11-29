import { z } from "zod";

/** Hosts often pass an empty field as "" rather than leaving it unset; treat that as unset, never as 0 or "". */
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

// All runtime configuration comes from env vars, validated once at startup.
// The validator key (QUORREL_VALIDATOR_KEY) is read only by index.ts to build the writer and is never logged.
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  CONCORDIUM_NETWORK: z.enum(["testnet", "mainnet"]).default("testnet"),
  CONCORDIUM_CAIP2: z.string().default("ccd:4221332d34e1694168c2a0c0b3fd0f27"),
  CONCORDIUM_GRPC_HOST: z.string().min(1).default("grpc.testnet.concordium.com"),
  CONCORDIUM_GRPC_PORT: z.coerce.number().int().positive().default(20000),
  CIS8004_CONTRACT: z.string().regex(/^\d+,\d+$/).default("12802,0"),
  CIS8_CONTRACT: z.string().regex(/^\d+,\d+$/).default("12801,0"),
  BASE_RPC_URL: z.string().url().default("https://sepolia.base.org"),
  /** Etherscan-style log API used to rebuild state quickly at start; the RPC scan is the fallback. */
  BLOCKSCOUT_API: z.string().url().default("https://base-sepolia.blockscout.com/api"),
  BASE_CHAIN_ID: z.coerce.number().int().positive().default(84532),
  ERC8004_IDENTITY: z.string().regex(/^0x[0-9a-fA-F]{40}$/).default("0x8004A818BFB912233c491871b3d84c89A494BD9e"),
  ERC8004_REPUTATION: z.string().regex(/^0x[0-9a-fA-F]{40}$/).default("0x8004B663056A597Dffe9eCcC1965A193B7388713"),
  FEEDBACK_TAG: z.string().min(1).max(64).default("quorrel/answerable"),
  /** Public base URL of this service; marks point at <PUBLIC_URL>/evidence/<hash>.json. */
  PUBLIC_URL: z.string().url().default("http://localhost:8787"),
  STATE_PATH: z.string().min(1).default("./data/state.json"),
  POLL_MS: z.coerce.number().int().min(2000).default(15_000),
  SWEEP_MS: z.coerce.number().int().min(10_000).default(120_000),
  CAP_MARKS_PER_OWNER_DAILY: z.coerce.number().int().min(0).default(5),
  CAP_DAILY_BUDGET_WEI: z.coerce.bigint().default(20_000_000_000_000_000n), // 0.02 ETH on testnet
  REVOCATION_RESERVE_WEI: z.coerce.bigint().default(2_000_000_000_000_000n), // 0.002 ETH kept for revokes
  /** Concordium account that sponsors x402 fees; its key comes from CCD_FACILITATOR_KEY (secret). */
  CCD_FACILITATOR_ADDRESS: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  /** Account that receives deep-check payments; defaults to the facilitator account. */
  PAY_TO: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  /** Deployed QuorrelGate on Base Sepolia, reported to MCP clients once it exists. */
  QUORREL_GATE: z.preprocess(blankToUndefined, z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional()),
  DEEP_CHECK_PRICE_MICROCCD: z.coerce.bigint().default(10_000_000n), // 10 CCD, above the sponsored transfer fee
  /** socket | xff-rightmost | header:<name>. Pick from /diag/headers evidence on the real host. */
  CLIENT_IP_SOURCE: z.string().default("socket"),
  /** "1" exposes /diag/headers; turn off once CLIENT_IP_SOURCE is settled. */
  DIAG_HEADERS: z.enum(["0", "1"]).default("0"),
  // Revoke demo on our own demo agent. The demo account's signing key is read from DEMO_CCD_KEY (a host secret), never from here.
  DEMO_TOKEN_ID: z.preprocess(blankToUndefined, z.coerce.number().int().nonnegative().optional()),
  DEMO_ERC8004_ID: z.preprocess(blankToUndefined, z.coerce.number().int().nonnegative().optional()),
  DEMO_CCD_ACCOUNT: z.preprocess(blankToUndefined, z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{50}$/).optional()),
  DEMO_EVM_PUBKEY: z.preprocess(blankToUndefined, z.string().regex(/^(0x)?04[0-9a-fA-F]{128}$/).optional()),
  DEMO_COOLDOWN_MS: z.coerce.number().int().min(60_000).default(5 * 60_000),
  DEMO_MAX_RUNS_PER_DAY: z.coerce.number().int().min(0).max(20).default(4),
  /** Base block of the validator's first mark; recovery reads our events from here. Unset: no recovery. */
  MARKS_FROM_BLOCK: z.preprocess(blankToUndefined, z.coerce.number().int().positive().optional()),
  /** "1" stops new marks; revocations always continue. */
  PAUSE_ISSUANCE: z.enum(["0", "1"]).default("0"),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid attester configuration: ${issues}`);
  }
  return parsed.data;
}
