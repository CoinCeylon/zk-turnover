// BondDatum, OutputReference datum and redeemers, matching lib/veil402/types.ak.
//
// Aiken:  BondDatum { provider, attestor, customer, service_id,
//                     bond_amount, compensation_amount, dispute_deadline }
// On-chain this is Constr 0 with 7 fields IN THIS ORDER. Byte arrays are hex
// strings in Mesh's "Mesh" data format; integers are numbers.
import { mConStr0, mConStr1, deserializeDatum } from "@meshsdk/core";
import { isKeyHash } from "./address.js";
import { MIN_PAYOUT_LOVELACE } from "./config.js";

/** Redeemers, in the order of `pub type BondAction` (WithdrawBond = 0, ClaimCompensation = 1). */
export const REDEEMER_WITHDRAW_BOND = mConStr0([]);
export const REDEEMER_CLAIM_COMPENSATION = mConStr1([]);

/** "12.5" ADA -> 12500000 lovelace, without floating-point rounding errors. */
export function adaToLovelace(input, label = "Amount") {
  const text = String(input ?? "").trim();
  if (!/^\d+(\.\d{1,6})?$/.test(text)) {
    throw new Error(`${label}: enter a positive ADA amount with at most 6 decimals.`);
  }
  const [whole, frac = ""] = text.split(".");
  const lovelace = Number(whole) * 1_000_000 + Number(frac.padEnd(6, "0"));
  if (!Number.isSafeInteger(lovelace)) throw new Error(`${label}: amount is too large.`);
  return lovelace;
}

export function lovelaceToAda(lovelace) {
  const n = BigInt(lovelace);
  const whole = n / 1_000_000n;
  const frac = (n % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export function textToHex(text) {
  return Array.from(encoder.encode(text), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToText(hex) {
  try {
    const bytes = new Uint8Array(hex.match(/.{2}/g)?.map((h) => parseInt(h, 16)) || []);
    return decoder.decode(bytes);
  } catch {
    return null; // not valid UTF-8 text
  }
}

/**
 * Validates bond parameters and returns the list of problems (empty = valid).
 * Mirrors the validator's rules, plus Cardano's minimum-ADA-per-output rule.
 */
export function validateBondParams(p, nowMs = Date.now()) {
  const errors = [];
  for (const role of ["provider", "attestor", "customer"]) {
    if (!isKeyHash(p[`${role}Hash`])) errors.push(`${role} key hash must be 28 bytes (56 hex characters).`);
  }
  if (isKeyHash(p.providerHash) && p.providerHash === p.customerHash) {
    // The validator sums all outputs per address. If customer == provider, the
    // compensation and the refund land on the same address and the claim can never pass.
    errors.push("Customer and provider must be different wallets.");
  }

  if (!p.serviceIdHex || !/^([0-9a-f]{2})+$/.test(p.serviceIdHex)) {
    errors.push("Service ID is required.");
  } else if (p.serviceIdHex.length > 128) {
    errors.push("Service ID must be at most 64 bytes.");
  }

  const bond = p.bondLovelace;
  const comp = p.compensationLovelace;
  if (!Number.isSafeInteger(bond) || bond <= 0) errors.push("Bond amount must be greater than 0.");
  if (!Number.isSafeInteger(comp) || comp <= 0) errors.push("Compensation must be greater than 0.");
  if (Number.isSafeInteger(bond) && Number.isSafeInteger(comp)) {
    if (comp > bond) errors.push("Compensation cannot be larger than the bond.");
    if (comp > 0 && comp < MIN_PAYOUT_LOVELACE) {
      errors.push(`Compensation must be at least ${lovelaceToAda(MIN_PAYOUT_LOVELACE)} ADA (Cardano minimum output).`);
    }
    const remaining = bond - comp;
    if (remaining > 0 && remaining < MIN_PAYOUT_LOVELACE) {
      errors.push(
        `Bond minus compensation must be 0 or at least ${lovelaceToAda(MIN_PAYOUT_LOVELACE)} ADA, ` +
          `so the provider's refund output is valid.`
      );
    }
  }

  if (!Number.isSafeInteger(p.deadlineMs)) {
    errors.push("Dispute deadline is required.");
  } else if (p.deadlineMs <= nowMs + 5 * 60 * 1000) {
    errors.push("Dispute deadline must be at least 5 minutes in the future.");
  }
  return errors;
}

/** Builds the inline datum. Throws if the parameters are invalid. */
export function buildBondDatum(p) {
  const errors = validateBondParams(p);
  if (errors.length) throw new Error(errors.join("\n"));
  return mConStr0([
    p.providerHash,
    p.attestorHash,
    p.customerHash,
    p.serviceIdHex,
    p.bondLovelace,
    p.compensationLovelace,
    p.deadlineMs, // POSIX time in milliseconds, same unit as the tx validity range
  ]);
}

/** The datum every payout output must carry: Aiken's OutputReference { transaction_id, output_index }. */
export function outputReferenceDatum(txHash, outputIndex) {
  if (!/^[0-9a-f]{64}$/.test(txHash)) throw new Error(`Invalid transaction hash: ${txHash}`);
  return mConStr0([txHash, outputIndex]);
}

/**
 * Decodes an inline datum (CBOR hex) into a BondDatum object.
 * Throws if it is not a well-formed BondDatum.
 */
export function decodeBondDatum(cborHex) {
  if (!cborHex) throw new Error("UTxO has no inline datum.");
  let d;
  try {
    d = deserializeDatum(cborHex);
  } catch {
    throw new Error("Inline datum is not valid Plutus data.");
  }
  if (Number(d?.constructor) !== 0 || !Array.isArray(d.fields) || d.fields.length !== 7) {
    throw new Error("Datum is not a BondDatum (expected constructor 0 with 7 fields).");
  }
  const [prov, att, cust, svc, bond, comp, deadline] = d.fields;
  const bytes = (f, name) => {
    if (typeof f?.bytes !== "string") throw new Error(`Datum field ${name} is not a byte array.`);
    return f.bytes;
  };
  const int = (f, name) => {
    if (f?.int === undefined) throw new Error(`Datum field ${name} is not an integer.`);
    const n = Number(f.int);
    if (!Number.isSafeInteger(n)) throw new Error(`Datum field ${name} is out of range.`);
    return n;
  };
  const datum = {
    providerHash: bytes(prov, "provider"),
    attestorHash: bytes(att, "attestor"),
    customerHash: bytes(cust, "customer"),
    serviceIdHex: bytes(svc, "service_id"),
    bondLovelace: int(bond, "bond_amount"),
    compensationLovelace: int(comp, "compensation_amount"),
    deadlineMs: int(deadline, "dispute_deadline"),
  };
  for (const r of ["providerHash", "attestorHash", "customerHash"]) {
    if (!isKeyHash(datum[r])) throw new Error(`Datum field ${r} is not a 28-byte key hash.`);
  }
  return datum;
}
