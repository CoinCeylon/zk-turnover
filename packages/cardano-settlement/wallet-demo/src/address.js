// Cardano address helpers.
import { deserializeAddress, serializeAddressObj, pubKeyAddress } from "@meshsdk/core";
import { NETWORK_ID } from "./config.js";

const HEX_28_BYTES = /^[0-9a-f]{56}$/;

export function isKeyHash(hex) {
  return typeof hex === "string" && HEX_28_BYTES.test(hex);
}

/**
 * Returns the 28-byte payment key hash of a bech32 address.
 * Rejects mainnet addresses and addresses controlled by a script,
 * because the contract needs a person's key (VerificationKeyHash).
 * @param {string} address bech32, e.g. addr_test1...
 * @param {string} label   used in error messages ("Attestor", ...)
 */
export function paymentKeyHashFromAddress(address, label = "Address") {
  const value = (address || "").trim();
  if (!value) throw new Error(`${label}: address is required.`);

  const expectedPrefix = NETWORK_ID === 0 ? "addr_test1" : "addr1";
  if (!value.startsWith(expectedPrefix)) {
    throw new Error(`${label}: must be a Preprod address starting with "${expectedPrefix}".`);
  }

  let parts;
  try {
    parts = deserializeAddress(value);
  } catch {
    throw new Error(`${label}: not a valid Cardano address.`);
  }

  if (parts.scriptHash) {
    throw new Error(`${label}: this is a script address. Use a normal wallet address.`);
  }
  if (!isKeyHash(parts.pubKeyHash)) {
    throw new Error(`${label}: address has no payment key hash.`);
  }
  return parts.pubKeyHash;
}

/**
 * The address the validator pays to: `address.from_verification_key(hash)`
 * in Aiken = an enterprise address (payment key only, no staking part).
 * Payout outputs MUST use this exact address or the validator rejects them.
 */
export function enterpriseAddressFromKeyHash(keyHash, networkId = NETWORK_ID) {
  if (!isKeyHash(keyHash)) throw new Error(`Invalid key hash: ${keyHash}`);
  return serializeAddressObj(pubKeyAddress(keyHash), networkId);
}

export function shorten(text, start = 12, end = 8) {
  if (!text || text.length <= start + end + 3) return text || "";
  return `${text.slice(0, start)}…${text.slice(-end)}`;
}
