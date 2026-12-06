// Loads the compiled Aiken validator from the blueprint (plutus.json),
// recomputes its hash and derives the script address.
import { SpendingBlueprint, applyCborEncoding } from "@meshsdk/core";
import { VALIDATOR_TITLE, EXPECTED_SCRIPT_HASH, NETWORK_ID } from "./config.js";

/**
 * @param {object} blueprint Parsed plutus.json
 * @returns {{title, compiledCode, scriptCbor, hash, address, blueprintHash}}
 * @throws if the validator is missing or its hash does not match.
 */
export function loadValidator(blueprint, { networkId = NETWORK_ID, expectedHash = EXPECTED_SCRIPT_HASH } = {}) {
  if (blueprint?.preamble?.plutusVersion !== "v3") {
    throw new Error(`Blueprint is not Plutus V3 (found "${blueprint?.preamble?.plutusVersion}").`);
  }

  // Match the exact title, so placeholder.placeholder.spend can never be picked.
  const entry = (blueprint.validators || []).find((v) => v.title === VALIDATOR_TITLE);
  if (!entry || !entry.compiledCode) {
    throw new Error(`Validator "${VALIDATOR_TITLE}" not found in plutus.json. Run "aiken build".`);
  }

  const bp = new SpendingBlueprint("V3", networkId);
  bp.noParamScript(entry.compiledCode);

  if (bp.hash !== entry.hash) {
    throw new Error(`Hash computed by Mesh (${bp.hash}) differs from plutus.json (${entry.hash}).`);
  }
  if (bp.hash !== expectedHash) {
    throw new Error(
      `Script hash mismatch. Expected ${expectedHash}, got ${bp.hash}. ` +
        `If you rebuilt the contract on purpose, update EXPECTED_SCRIPT_HASH in src/config.js.`
    );
  }

  return {
    title: entry.title,
    compiledCode: entry.compiledCode,
    // Transactions need the script wrapped in one more CBOR byte-string layer.
    scriptCbor: applyCborEncoding(entry.compiledCode),
    hash: bp.hash,
    address: bp.address,
  };
}
