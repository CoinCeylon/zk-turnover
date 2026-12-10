import "dotenv/config";
import {
  DEMO_ADDRESSES,
  readSwitchboardConfig,
  type SwitchboardConfig,
} from "@zk-turnover/contracts-spec";

export interface GatewayConfig {
  port: number;
  baseUrl: string;
  corsOrigins: string[];
  sqlitePath: string;
  aiAgentApiKey: string;
  vaultScriptAddress: string;
  protocolTreasuryAddress: string;
  receiptPrivateKeyPem: string;
  switchboard: SwitchboardConfig;
}

export function loadGatewayConfig(
  overrides: Record<string, string | undefined> = {},
): GatewayConfig {
  const mergedEnv: Record<string, string | undefined> = {
    ...process.env,
    ...overrides,
  };

  const switchboard = readSwitchboardConfig(mergedEnv);
  const rawPort = Number(mergedEnv["GATEWAY_PORT"] ?? mergedEnv["PORT"] ?? 4000);
  const port = Number.isInteger(rawPort) && rawPort > 0 ? rawPort : 4000;

  const rawOrigins = mergedEnv["CORS_ORIGIN"] ?? "http://localhost:3000,http://localhost:5173";
  const corsOrigins = rawOrigins
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    port,
    baseUrl: mergedEnv["GATEWAY_BASE_URL"]?.trim() || `http://127.0.0.1:${port}`,
    corsOrigins,
    sqlitePath: mergedEnv["SQLITE_PATH"]?.trim() || "./data/gateway.sqlite",
    aiAgentApiKey: mergedEnv["AI_AGENT_API_KEY"]?.trim() || "",
    vaultScriptAddress:
      mergedEnv["CARDANO_SLA_VAULT_SCRIPT_ADDRESS"]?.trim() || DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
    protocolTreasuryAddress:
      mergedEnv["CARDANO_PROTOCOL_TREASURY_ADDRESS"]?.trim() ||
      DEMO_ADDRESSES.PROTOCOL_TREASURY_PREPROD,
    receiptPrivateKeyPem: mergedEnv["GATEWAY_RECEIPT_PRIVATE_KEY_PEM"]?.trim() || "",
    switchboard,
  };
}
