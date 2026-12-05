// Reading from the Cardano Preprod blockchain (through Koios) and time helpers.
import { KoiosProvider, SLOT_CONFIG_NETWORK, unixTimeToEnclosingSlot } from "@meshsdk/core";
import { NETWORK, KOIOS_PROXY_PATH } from "./config.js";
import { decodeBondDatum } from "./datum.js";

// Browser: go through the same-origin Vite proxy (Koios POST responses lack CORS
// headers). The placeholder token only fills Mesh's required Authorization
// header (its URL form otherwise sends "Bearer undefined"); the proxy strips it.
// Node (tests): no CORS, so talk to Koios directly with the network-name form.
export const provider =
  typeof window !== "undefined"
    ? new KoiosProvider(`${window.location.origin}${KOIOS_PROXY_PATH}`, "via-proxy")
    : new KoiosProvider(NETWORK);

const slotConfig = SLOT_CONFIG_NETWORK[NETWORK];

/** Slot whose start time is <= unixMs. */
export function slotAt(unixMs) {
  return unixTimeToEnclosingSlot(unixMs, slotConfig);
}

/** Start time (ms) of a slot. */
export function slotStartMs(slot) {
  return slotConfig.zeroTime + (slot - slotConfig.zeroSlot) * slotConfig.slotLength;
}

export function lovelaceOf(amount) {
  return Number(amount.find((a) => a.unit === "lovelace")?.quantity ?? 0);
}

export function errorMessage(err) {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  if (err.info) return String(err.info); // CIP-30 wallet errors
  if (err.message) return err.message;
  if (err.data) return typeof err.data === "string" ? err.data : JSON.stringify(err.data);
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/**
 * Like provider.fetchAddressUTxOs, but THROWS on network/API errors.
 * (Mesh 1.9.2's version catches every error and returns [], which would make
 * a failed request look like "no bonds".) Uses Mesh's own Koios mapping.
 */
export async function fetchAddressUtxosStrict(address) {
  const data = await provider.post("address_info", { _addresses: [address] });
  if (!Array.isArray(data)) throw new Error("Unexpected response from Koios.");
  return data.flatMap((info) => info.utxo_set || []).map((u) => provider.toUTxO(u, address));
}

/**
 * All UTxOs at the script address, each with its decoded BondDatum
 * (or an error if the datum is missing or malformed).
 */
export async function fetchBonds(scriptAddress) {
  const utxos = await fetchAddressUtxosStrict(scriptAddress);
  return utxos.map((utxo) => {
    const bond = {
      utxo,
      txHash: utxo.input.txHash,
      outputIndex: utxo.input.outputIndex,
      lovelace: lovelaceOf(utxo.output.amount),
      onlyAda: utxo.output.amount.every((a) => a.unit === "lovelace"),
      datum: null,
      error: null,
    };
    try {
      bond.datum = decodeBondDatum(utxo.output.plutusData);
      if (bond.lovelace !== bond.datum.bondLovelace) {
        // The validator's bond_is_funded check would reject any spend of this UTxO.
        bond.error = `Holds ${bond.lovelace} lovelace but the datum says ${bond.datum.bondLovelace}. It can never be spent.`;
      }
    } catch (e) {
      bond.error = errorMessage(e);
    }
    return bond;
  });
}

/** Phase of a valid bond, based on the dispute deadline. */
export function bondPhase(datum, nowMs = Date.now()) {
  return nowMs < datum.deadlineMs ? "claim-window" : "withdrawable";
}

/**
 * Waits until Koios has indexed the transaction (it is in a block).
 * Returns the transaction's outputs. Throws on timeout.
 */
export async function waitForConfirmation(txHash, { timeoutMs = 6 * 60 * 1000, intervalMs = 10_000, onTick } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const outputs = await provider.fetchUTxOs(txHash);
      if (outputs?.length) return outputs;
    } catch {
      // Not indexed yet. Keep waiting.
    }
    onTick?.(Math.round((Date.now() - start) / 1000));
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Transaction ${txHash} was not seen on-chain within ${Math.round(timeoutMs / 60000)} minutes. ` +
      `It may still confirm later. Check the explorer, then press "Refresh bonds".`
  );
}
