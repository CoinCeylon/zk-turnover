// Unit tests for the frontend modules. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serializeData } from "@meshsdk/core";
import {
  adaToLovelace,
  lovelaceToAda,
  textToHex,
  hexToText,
  validateBondParams,
  buildBondDatum,
  decodeBondDatum,
  outputReferenceDatum,
  REDEEMER_WITHDRAW_BOND,
  REDEEMER_CLAIM_COMPENSATION,
} from "../src/datum.js";
import { paymentKeyHashFromAddress, enterpriseAddressFromKeyHash } from "../src/address.js";
import { loadValidator } from "../src/validator.js";
import { slotAt, slotStartMs } from "../src/chain.js";

const blueprint = JSON.parse(readFileSync(new URL("../../aiken/plutus.json", import.meta.url), "utf8"));
const SCRIPT_ADDRESS = "addr_test1wqfh9lwt8suztzsmzucvxd8088js572jxwajvxucszhvkwq6wanh8";

const base = {
  providerHash: "aa".repeat(28),
  attestorHash: "bb".repeat(28),
  customerHash: "cc".repeat(28),
  serviceIdHex: textToHex("weather-api"),
  bondLovelace: 100_000_000,
  compensationLovelace: 10_000_000,
  deadlineMs: 4_102_444_800_000, // 2100-01-01
};

// ---------------------------------------------------------------- encoding

test("BondDatum CBOR matches the Aiken encoding (validators/datum_encoding.test.ak)", () => {
  assert.equal(
    serializeData(buildBondDatum(base)),
    "d8799f581caaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa581cbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb581ccccccccccccccccccccccccccccccccccccccccccccccccccccccccc4b776561746865722d6170691a05f5e1001a009896801b000003bb2cc3d800ff"
  );
});

test("OutputReference CBOR matches the Aiken encoding", () => {
  assert.equal(
    serializeData(outputReferenceDatum("11".repeat(32), 2)),
    "d8799f5820111111111111111111111111111111111111111111111111111111111111111102ff"
  );
});

test("redeemers follow BondAction constructor order", () => {
  assert.equal(serializeData(REDEEMER_WITHDRAW_BOND), "d87980"); // Constr 0 = WithdrawBond
  assert.equal(serializeData(REDEEMER_CLAIM_COMPENSATION), "d87a80"); // Constr 1 = ClaimCompensation
});

test("decodeBondDatum round-trips", () => {
  assert.deepEqual(decodeBondDatum(serializeData(buildBondDatum(base))), base);
});

test("decodeBondDatum rejects non-bond data", () => {
  assert.throws(() => decodeBondDatum(undefined), /no inline datum/);
  assert.throws(() => decodeBondDatum(serializeData(outputReferenceDatum("11".repeat(32), 0))), /not a BondDatum/);
  assert.throws(() => decodeBondDatum("zz"), /not valid Plutus data/);
});

test("service id text <-> hex", () => {
  assert.equal(textToHex("weather-api"), "776561746865722d617069");
  assert.equal(hexToText("776561746865722d617069"), "weather-api");
  assert.equal(hexToText("ff"), null);
});

// ---------------------------------------------------------------- amounts

test("ADA to lovelace without float errors", () => {
  assert.equal(adaToLovelace("100"), 100_000_000);
  assert.equal(adaToLovelace("0.1"), 100_000);
  assert.equal(adaToLovelace("2.000001"), 2_000_001);
  assert.equal(lovelaceToAda(2_500_000), "2.5");
  for (const bad of ["", "-1", "abc", "1.1234567", "1e6"]) assert.throws(() => adaToLovelace(bad));
});

// ---------------------------------------------------------------- validation

const errorsFor = (overrides) => validateBondParams({ ...base, ...overrides }, Date.now());

test("valid params have no errors", () => assert.deepEqual(errorsFor({}), []));
test("rejects compensation > bond", () => assert.match(errorsFor({ compensationLovelace: 110_000_000 }).join(), /cannot be larger/));
test("rejects zero compensation", () => assert.match(errorsFor({ compensationLovelace: 0 }).join(), /greater than 0/));
test("rejects zero bond", () => assert.match(errorsFor({ bondLovelace: 0 }).join(), /Bond amount must be greater than 0/));
test("rejects compensation below min UTxO", () => assert.match(errorsFor({ compensationLovelace: 1_000_000 }).join(), /at least 2 ADA/));
test("rejects tiny provider refund", () => assert.match(errorsFor({ compensationLovelace: 99_000_000 }).join(), /0 or at least/));
test("allows compensation == bond (no refund output)", () => assert.deepEqual(errorsFor({ compensationLovelace: 100_000_000 }), []));
test("rejects past deadline", () => assert.match(errorsFor({ deadlineMs: Date.now() - 1000 }).join(), /future/));
test("rejects bad key hash", () => assert.match(errorsFor({ attestorHash: "abcd" }).join(), /attestor key hash/));
test("rejects customer == provider", () => assert.match(errorsFor({ customerHash: base.providerHash }).join(), /must be different/));
test("buildBondDatum refuses invalid params", () => assert.throws(() => buildBondDatum({ ...base, compensationLovelace: 0 })));

// ---------------------------------------------------------------- addresses

test("enterprise address round-trips to the same key hash", () => {
  const addr = enterpriseAddressFromKeyHash(base.providerHash);
  assert.match(addr, /^addr_test1v/);
  assert.equal(paymentKeyHashFromAddress(addr), base.providerHash);
});

test("rejects script, mainnet and malformed addresses", () => {
  assert.throws(() => paymentKeyHashFromAddress(SCRIPT_ADDRESS), /script address/);
  assert.throws(() => paymentKeyHashFromAddress("addr1qxyz"), /Preprod address/);
  assert.throws(() => paymentKeyHashFromAddress("addr_test1garbage"), /not a valid/);
  assert.throws(() => paymentKeyHashFromAddress(""), /required/);
});

// ---------------------------------------------------------------- validator

test("loads the real SLA validator from plutus.json and verifies its hash", () => {
  const v = loadValidator(blueprint);
  assert.equal(v.title, "sla_revenue_vault.sla_revenue_vault.spend");
  assert.equal(v.hash, "1372fdcb3c38258a1b1730c334ef39e50a795233bb261b9880aecb38");
  assert.equal(v.address, SCRIPT_ADDRESS);
});

test("fails loudly on hash mismatch or missing validator", () => {
  assert.throws(() => loadValidator(blueprint, { expectedHash: "00".repeat(28) }), /mismatch/);
  const onlyPlaceholder = { ...blueprint, validators: blueprint.validators.filter((v) => v.title.startsWith("placeholder")) };
  assert.throws(() => loadValidator(onlyPlaceholder), /not found/);
});

// ---------------------------------------------------------------- time

test("withdraw lower bound is strictly after the deadline; claim upper bound is not after it", () => {
  for (const deadline of [base.deadlineMs, base.deadlineMs + 1, base.deadlineMs + 999]) {
    assert.ok(slotStartMs(slotAt(deadline) + 1) > deadline, "withdraw: is_entirely_after needs lower > deadline");
    assert.ok(slotStartMs(slotAt(deadline)) <= deadline, "claim: is_entirely_before needs upper <= deadline");
  }
});
