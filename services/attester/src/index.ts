import { loadConfig } from "./config.js";
import { startHealthServer, type HealthState } from "./health.js";

const config = loadConfig();
const state: HealthState = {
  startedAt: new Date().toISOString(),
  network: { concordium: config.CONCORDIUM_GRPC_HOST, base: config.BASE_CHAIN_ID },
  lastConcordiumBlock: null,
  lastBaseTx: null,
};

startHealthServer(config.PORT, () => state);
console.log(`attester listening on :${config.PORT} (Concordium ${config.CONCORDIUM_GRPC_HOST}, Base chain ${config.BASE_CHAIN_ID})`);
