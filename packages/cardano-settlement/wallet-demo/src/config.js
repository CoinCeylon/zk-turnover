// Central place for network and contract settings.

/** Mesh network name. The app only supports Cardano Preprod. */
export const NETWORK = "preprod";

/** CIP-30 network id: 0 = any testnet (Preprod or Preview), 1 = mainnet. */
export const NETWORK_ID = 0;

/** Exact title of the spending validator inside plutus.json. */
export const VALIDATOR_TITLE = "sla_revenue_vault.sla_revenue_vault.spend";

/**
 * Script hash we expect the compiled validator to produce.
 * If you change and rebuild the Aiken contract, update this value
 * (run `node getScriptAddress.mjs` in ../aiken to see the new hash).
 */
export const EXPECTED_SCRIPT_HASH =
  "1372fdcb3c38258a1b1730c334ef39e50a795233bb261b9880aecb38";

/**
 * In the browser, Koios is reached through the Vite proxy at /koios (see
 * vite.config.js), because Koios does not send CORS headers for POST requests.
 * An optional KOIOS_TOKEN is added by the proxy, so it never reaches the browser.
 */
export const KOIOS_PROXY_PATH = "/koios";

/** Explorer used for transaction links. */
export const EXPLORER_TX_URL = "https://preprod.cardanoscan.io/transaction/";

/**
 * Smallest ADA amount we allow for each payout output.
 * Cardano rejects outputs below a minimum ("min UTxO", about 1.2 ADA for an
 * output with a small inline datum). The validator does not check this, so the
 * frontend does, with a safety margin.
 */
export const MIN_PAYOUT_LOVELACE = 2_000_000;

/** How long a compensation claim transaction stays valid (if before the deadline). */
export const CLAIM_VALIDITY_MS = 15 * 60 * 1000;
