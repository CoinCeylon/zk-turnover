// Eternl wallet connection through CIP-30 (wrapped by Mesh's BrowserWallet).
// The app never sees private keys or seed phrases: Eternl signs inside the extension.
import { BrowserWallet } from "@meshsdk/core";
import { NETWORK_ID } from "./config.js";
import { paymentKeyHashFromAddress } from "./address.js";
import { provider, lovelaceOf, errorMessage } from "./chain.js";

export const WALLET_NAME = "eternl";

export function isEternlInstalled() {
  return Boolean(window.cardano?.[WALLET_NAME]);
}

/** Turns CIP-30 error codes into readable messages. */
export function walletErrorMessage(err) {
  const code = err?.code;
  const info = errorMessage(err);
  if (code === 2 || /declin|reject|cancel/i.test(info)) return "You declined the request in Eternl.";
  if (code === -3 || /refused/i.test(info)) return "Eternl refused the connection. Allow this site in Eternl and try again.";
  if (code === -4 || /account change/i.test(info)) return "The Eternl account changed. Reconnect the wallet.";
  return info;
}

/**
 * Connects to Eternl and reads the wallet details.
 * @returns {{wallet, networkId, changeAddress, usedAddresses, paymentKeyHash, lovelace, utxoCount}}
 */
export async function connectWallet() {
  if (!isEternlInstalled()) {
    throw new Error("Eternl wallet not detected. Install the Eternl browser extension and reload the page.");
  }

  let wallet;
  try {
    wallet = await BrowserWallet.enable(WALLET_NAME);
  } catch (e) {
    throw new Error(walletErrorMessage(e));
  }
  return { wallet, ...(await readWalletInfo(wallet)) };
}

export async function readWalletInfo(wallet) {
  const networkId = await wallet.getNetworkId();
  const changeAddress = await wallet.getChangeAddress();
  const usedAddresses = await wallet.getUsedAddresses();
  const utxos = await wallet.getUtxos();

  if (networkId !== NETWORK_ID) {
    throw new Error("Eternl is on Mainnet. Switch Eternl to the Preprod testnet and reconnect.");
  }

  // Proper address parsing: rejects script addresses and wrong networks.
  const paymentKeyHash = paymentKeyHashFromAddress(changeAddress, "Connected wallet");

  return {
    networkId,
    changeAddress,
    usedAddresses,
    paymentKeyHash,
    lovelace: utxos.reduce((sum, u) => sum + lovelaceOf(u.output.amount), 0),
    utxoCount: utxos.length,
    networkCheck: await checkPreprod(utxos),
  };
}

/**
 * CIP-30 network id 0 means "a testnet" (Preprod OR Preview).
 * To tell them apart, we look up one of the wallet's UTxOs on Preprod.
 * @returns {"preprod" | "not-preprod" | "unknown"}
 */
async function checkPreprod(utxos) {
  if (!utxos.length) return "unknown";
  try {
    const found = await provider.fetchUTxOs(utxos[0].input.txHash);
    return found?.length ? "preprod" : "not-preprod";
  } catch {
    return "not-preprod";
  }
}

/**
 * Collateral is needed for every transaction that runs a script (withdraw/claim).
 * Prefers the collateral configured in Eternl; otherwise picks the smallest
 * ADA-only UTxO of at least 5 ADA.
 */
export async function getCollateral(wallet) {
  try {
    const configured = await wallet.getCollateral();
    if (configured?.length) return configured[0];
  } catch {
    // Wallet has no collateral set. Fall back below.
  }
  const utxos = await wallet.getUtxos();
  const candidates = utxos
    .filter((u) => u.output.amount.length === 1 && lovelaceOf(u.output.amount) >= 5_000_000)
    .sort((a, b) => lovelaceOf(a.output.amount) - lovelaceOf(b.output.amount));
  if (!candidates.length) {
    throw new Error(
      "No collateral available. In Eternl, open Settings → Collateral and set 5 ADA as collateral, then try again."
    );
  }
  return candidates[0];
}
