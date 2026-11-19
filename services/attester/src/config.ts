import { z } from "zod";

// All runtime configuration comes from env vars, validated once at startup.
// Secrets (the Base validator key) are read by the signer module only, never logged.
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  CONCORDIUM_GRPC_HOST: z.string().min(1).default("grpc.testnet.concordium.com"),
  CONCORDIUM_GRPC_PORT: z.coerce.number().int().positive().default(20000),
  CIS8004_CONTRACT: z.string().regex(/^\d+,\d+$/).default("12802,0"),
  CIS8_CONTRACT: z.string().regex(/^\d+,\d+$/).default("12801,0"),
  BASE_RPC_URL: z.string().url().default("https://sepolia.base.org"),
  BASE_CHAIN_ID: z.coerce.number().int().positive().default(84532),
  ERC8004_IDENTITY: z.string().regex(/^0x[0-9a-fA-F]{40}$/).default("0x8004A818BFB912233c491871b3d84c89A494BD9e"),
  ERC8004_REPUTATION: z.string().regex(/^0x[0-9a-fA-F]{40}$/).default("0x8004B663056A597Dffe9eCcC1965A193B7388713"),
  FEEDBACK_TAG: z.string().min(1).max(64).default("quorrel/answerable"),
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
