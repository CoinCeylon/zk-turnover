import { pathToFileURL } from "node:url";
import {
  MockCardanoAdapter,
  MockMidnightAdapter,
  readSwitchboardConfig,
  type CardanoAdapter,
  type MidnightAdapter,
} from "@zk-turnover/contracts-spec";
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

  const midnight: MidnightAdapter =
    config.midnightMode === "live" && liveOverrides?.midnight
      ? liveOverrides.midnight
      : new MockMidnightAdapter();

  const cardano: CardanoAdapter =
    config.cardanoMode === "live" && liveOverrides?.cardano
      ? liveOverrides.cardano
      : new MockCardanoAdapter();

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
