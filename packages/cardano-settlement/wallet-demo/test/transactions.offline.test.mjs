// Offline end-to-end test of the transaction builders.
//
// A simulated chain (OfflineFetcher) holds a bond UTxO at the real script
// address and some wallet UTxOs. Each transaction is built with the SAME code
// the app uses, and Mesh evaluates the REAL compiled validator locally (Scalus).
// No network, no wallet and no real ADA are involved. The key hashes below are
// test values, not real wallets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfflineFetcher, mConStr0, serializeData } from "@meshsdk/core";
import { loadValidator } from "../src/validator.js";
import { enterpriseAddressFromKeyHash } from "../src/address.js";
import { textToHex } from "../src/datum.js";
import { buildCreateBondTx, buildWithdrawTx, buildClaimTx } from "../src/transactions.js";

const blueprint = JSON.parse(readFileSync(new URL("../../aiken/plutus.json", import.meta.url), "utf8"));
const validator = loadValidator(blueprint);

const PROVIDER = "a1".repeat(28);
const ATTESTOR = "b2".repeat(28);
const CUSTOMER = "c3".repeat(28);
const HOUR = 3_600_000;

const ada = (n) => [{ unit: "lovelace", quantity: String(n * 1_000_000) }];

/** Encodes the datum exactly as the app does, without the "deadline in the future" form check. */
function datumCbor(d) {
  return serializeData(
    mConStr0([d.providerHash, d.attestorHash, d.customerHash, d.serviceIdHex, d.bondLovelace, d.compensationLovelace, d.deadlineMs])
  );
}

/** Builds a simulated chain: one bond at the script, plus wallet + collateral UTxOs for `walletKey`. */
function setup({ deadlineMs, bond = 10, comp = 3, walletKey }) {
  const datum = {
    providerHash: PROVIDER,
    attestorHash: ATTESTOR,
    customerHash: CUSTOMER,
    serviceIdHex: textToHex("weather-api"),
    bondLovelace: bond * 1_000_000,
    compensationLovelace: comp * 1_000_000,
    deadlineMs,
  };
  const walletAddress = enterpriseAddressFromKeyHash(walletKey);
  const bondUtxo = {
    input: { txHash: "ab".repeat(32), outputIndex: 0 },
    output: { address: validator.address, amount: ada(bond), plutusData: datumCbor(datum) },
  };
  const walletUtxo = { input: { txHash: "cd".repeat(32), outputIndex: 0 }, output: { address: walletAddress, amount: ada(50) } };
  const collateral = { input: { txHash: "ef".repeat(32), outputIndex: 0 }, output: { address: walletAddress, amount: ada(5) } };
  const fetcher = new OfflineFetcher("preprod");
  fetcher.addUTxOs([bondUtxo, walletUtxo, collateral]);
  return {
    datum,
    args: {
      bondUtxo,
      scriptCbor: validator.scriptCbor,
      collateral,
      walletUtxos: [walletUtxo],
      changeAddress: walletAddress,
      fetcher,
    },
  };
}

// Message Mesh gives when the compiled validator itself returns False.
const VALIDATOR_REJECTED = /script evaluation failed.*1372fdcb3c38258a1b1730c334ef39e50a795233bb261b9880aecb38/s;
const isTxHex = (hex) => typeof hex === "string" && /^[0-9a-f]+$/.test(hex) && hex.length > 200;

// ---------------------------------------------------------------- create

test("create bond: builds a transaction paying the script with the inline BondDatum", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: PROVIDER });
  const tx = await buildCreateBondTx({
    params: datum,
    scriptAddress: validator.address,
    walletUtxos: args.walletUtxos,
    changeAddress: args.changeAddress,
    fetcher: args.fetcher,
  });
  assert.ok(isTxHex(tx));
  assert.ok(tx.includes(datumCbor(datum)), "inline datum bytes are in the transaction");
});

// ---------------------------------------------------------------- withdraw

test("withdraw: validator ACCEPTS full bond to provider after the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() - HOUR, walletKey: PROVIDER });
  assert.ok(isTxHex(await buildWithdrawTx({ ...args, datum })));
});

test("withdraw: validator REJECTS a withdrawal before the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: PROVIDER });
  // Lie to the builder about the deadline so it sets a validity range the validator must reject.
  const lie = { ...datum, deadlineMs: Date.now() - HOUR };
  await assert.rejects(buildWithdrawTx({ ...args, datum: lie }), VALIDATOR_REJECTED);
});

test("withdraw: validator ACCEPTS any payout after the deadline (provider can always recover funds)", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() - HOUR, walletKey: PROVIDER });
  assert.ok(isTxHex(await buildWithdrawTx({ ...args, datum: { ...datum, bondLovelace: 9_000_000 } })));
});

test("withdraw: validator REJECTS when signed by someone other than the provider", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() - HOUR, walletKey: ATTESTOR });
  await assert.rejects(buildWithdrawTx({ ...args, datum: { ...datum, providerHash: ATTESTOR } }), VALIDATOR_REJECTED);
});

test("withdraw: app refuses to build before the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: PROVIDER });
  await assert.rejects(async () => buildWithdrawTx({ ...args, datum }), /opens after the dispute deadline/);
});

// ---------------------------------------------------------------- claim

test("claim: validator ACCEPTS compensation to customer + remainder to provider before the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: ATTESTOR });
  assert.ok(isTxHex(await buildClaimTx({ ...args, datum })));
});

test("claim: validator ACCEPTS compensation == bond (no provider output)", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, bond: 10, comp: 10, walletKey: ATTESTOR });
  assert.ok(isTxHex(await buildClaimTx({ ...args, datum })));
});

test("claim: validator REJECTS without the attestor's signature", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: CUSTOMER });
  await assert.rejects(buildClaimTx({ ...args, datum: { ...datum, attestorHash: CUSTOMER } }), VALIDATOR_REJECTED);
});

test("claim: validator REJECTS after the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() - HOUR, walletKey: ATTESTOR });
  const lie = { ...datum, deadlineMs: Date.now() + HOUR };
  await assert.rejects(buildClaimTx({ ...args, datum: lie }), VALIDATOR_REJECTED);
});

test("claim: validator REJECTS an incorrect payout amount", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() + HOUR, walletKey: ATTESTOR });
  await assert.rejects(buildClaimTx({ ...args, datum: { ...datum, compensationLovelace: 5_000_000 } }), VALIDATOR_REJECTED);
});

test("claim: app refuses to build after the deadline", async () => {
  const { datum, args } = setup({ deadlineMs: Date.now() - HOUR, walletKey: ATTESTOR });
  await assert.rejects(async () => buildClaimTx({ ...args, datum }), /deadline has passed/);
});
