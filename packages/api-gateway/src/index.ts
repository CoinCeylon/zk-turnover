import { pathToFileURL } from "node:url";
import {
  DEMO_ADDRESSES,
  MockCardanoAdapter,
  MockMidnightAdapter,
  NETWORK_CONFIG,
  readSwitchboardConfig,
  type CardanoAdapter,
  type MidnightAdapter,
} from "@zk-turnover/contracts-spec";
import { LiveCardanoAdapter } from "@zk-turnover/cardano-settlement";
import { LiveMidnightAdapter } from "@zk-turnover/midnight-privacy";
import { createGatewayApp, type GatewayRuntimeAdapters } from "./server.js";

export * from "./middleware/zkAuthMiddleware.js";
export type { GatewayRuntimeAdapters } from "./server.js";
export { createGatewayApp, type CreateGatewayAppOptions } from "./server.js";
export {
  createVeil402GateMiddleware,
  buildHttp402Challenge,
  parseZkProofHeaders,
  type X402GateDependencies,
  type VerifiedGateContext,
} from "./middleware/x402Gate.js";
export { AutonomousResearchAgent, BudgetCapExceededError } from "./agent/researchAgent.js";
export { GatewayCredentialManager, type BusinessPassPresetId } from "./agent/credentialManager.js";
export { SqliteGatewayStore } from "./store/gatewayStore.js";
export { Ed25519ReceiptSigner, verifyDeliveryReceipt } from "./crypto/receiptSigner.js";

export function resolveGatewayAdapters(
  env: Record<string, string | undefined> = process.env,
  liveOverrides?: Partial<GatewayRuntimeAdapters>,
): GatewayRuntimeAdapters {
  const config = readSwitchboardConfig(env);

  let midnight: MidnightAdapter;
  if (config.midnightMode === "live") {
    midnight =
      liveOverrides?.midnight ??
      new LiveMidnightAdapter({
        proofServerUrl:
          env["MIDNIGHT_PROOF_SERVER_URL"]?.trim() ||
          NETWORK_CONFIG.MIDNIGHT_DEFAULT_PROOF_SERVER_URL,
        contractAddress:
          env["MIDNIGHT_ACCESS_GATE_CONTRACT_ADDRESS"]?.trim() ||
          "midnight_access_gate_testnet_v1",
        indexerUrl: env["MIDNIGHT_INDEXER_URL"]?.trim() || undefined,
        nodeUrl: env["MIDNIGHT_NODE_URL"]?.trim() || undefined,
        allowLocalFallback: env["MIDNIGHT_ALLOW_LOCAL_FALLBACK"]?.trim().toLowerCase() === "true",
      });
  } else {
    midnight = new MockMidnightAdapter();
  }

  let cardano: CardanoAdapter;
  if (config.cardanoMode === "live") {
    const networkRaw = env["CARDANO_NETWORK"]?.trim().toLowerCase();
    cardano =
      liveOverrides?.cardano ??
      new LiveCardanoAdapter({
        network: networkRaw === "preview" ? "preview" : "preprod",
        scriptAddress:
          env["CARDANO_SLA_VAULT_SCRIPT_ADDRESS"]?.trim() || DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
        protocolTreasuryAddress:
          env["CARDANO_PROTOCOL_TREASURY_ADDRESS"]?.trim() ||
          DEMO_ADDRESSES.PROTOCOL_TREASURY_PREPROD,
        blockfrostApiKey: env["BLOCKFROST_PREPROD_API_KEY"]?.trim() || undefined,
        koiosUrl:
          env["KOIOS_PREPROD_URL"]?.trim() || NETWORK_CONFIG.CARDANO_KOIOS_PREPROD_URL,
      });
  } else {
    cardano = new MockCardanoAdapter();
  }

  return { midnight, cardano };
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isExecutedDirectly()) {
  const runtime = createGatewayApp({
    resolveAdapters: (env) => resolveGatewayAdapters(env),
  });

  const server = runtime.app.listen(runtime.config.port, () => {
    runtime.setBaseUrl(`http://127.0.0.1:${runtime.config.port}`);
    console.log("[api-gateway] Switchboard:", runtime.config.switchboard);
    console.log("[api-gateway] Active adapters:", {
      midnight: runtime.adapters.midnight.mode,
      cardano: runtime.adapters.cardano.mode,
    });
    console.log(`[api-gateway] Listening on http://localhost:${runtime.config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      runtime.store.close();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
