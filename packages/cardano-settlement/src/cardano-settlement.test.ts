import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_REVENUE_SPLIT_BPS,
  DEMO_ADDRESSES,
  sha256Hex,
} from "@zk-turnover/contracts-spec";
import {
  COMPILED_VALIDATORS,
  LiveCardanoAdapter,
  loadCompiledBlueprint,
} from "./index.js";

test("loads compiled Aiken Plutus V3 blueprint and validates both script hashes", () => {
  const bp = loadCompiledBlueprint();
  assert.equal(bp.plutusVersion, "v3");
  assert.equal(bp.slaRevenueVault.hash, COMPILED_VALIDATORS.SLA_REVENUE_VAULT.expectedHash);
  assert.equal(bp.revenueSettlement.hash, COMPILED_VALIDATORS.REVENUE_SETTLEMENT.expectedHash);
  assert.ok(bp.slaRevenueVault.compiledCode.length > 100);
  assert.ok(bp.revenueSettlement.compiledCode.length > 100);
});

test("LiveCardanoAdapter builds x402 payment, submits via Blockfrost/Koios fetcher, and computes 75/20/5 split", async () => {
  const fakeTxHash = sha256Hex("preprod-submitted-tx");
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/tx/submit") || url.endsWith("/submittx")) {
      return new Response(JSON.stringify(fakeTxHash), { status: 200 });
    }
    if (url.includes("/utxos")) {
      return new Response(
        JSON.stringify([
          { tx_hash: fakeTxHash, amount: [{ unit: "lovelace", quantity: "50000000" }] },
        ]),
        { status: 200 },
      );
    }
    return new Response("not found", { status: 404 });
  };

  const adapter = new LiveCardanoAdapter({
    network: "preprod",
    scriptAddress: DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
    protocolTreasuryAddress: DEMO_ADDRESSES.PROTOCOL_TREASURY_PREPROD,
    blockfrostApiKey: "test-key-offline",
    fetchImpl: mockFetch,
  });

  const unsigned = await adapter.buildX402PaymentTx({
    endpointId: "lk-export-tariff-intel",
    toScriptAddress: DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
    amountLovelace: "2000000",
    payerAddress: DEMO_ADDRESSES.DEMO_BUYER_PREPROD,
    nullifierHash: sha256Hex("nullifier-1"),
    policyId: "pol-export-tier2-lk-eu-uk",
    splitBps: DEFAULT_REVENUE_SPLIT_BPS,
  });
  assert.equal(unsigned.mode, "live");

  const settled = await adapter.verifyAndSubmitX402Tx({
    signedTxCbor: unsigned.unsignedTxCbor,
    expectedLovelace: "2000000",
    expectedScriptAddress: DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
    endpointId: "lk-export-tariff-intel",
    splitBps: DEFAULT_REVENUE_SPLIT_BPS,
  });
  assert.equal(settled.valid, true);
  assert.equal(settled.txHash, fakeTxHash);
  assert.equal(settled.split.datasetOwnerLovelace, "1500000");
  assert.equal(settled.split.apiOperatorLovelace, "400000");
  assert.equal(settled.split.protocolTreasuryLovelace, "100000");

  const invalidHex = await adapter.verifyAndSubmitX402Tx({
    signedTxCbor: "not-valid-hex!",
    expectedLovelace: "2000000",
    expectedScriptAddress: DEMO_ADDRESSES.VAULT_SCRIPT_PREPROD,
    endpointId: "lk-export-tariff-intel",
    splitBps: DEFAULT_REVENUE_SPLIT_BPS,
  });
  assert.equal(invalidHex.valid, false);

  const bondStatus = await adapter.getSlaBondStatus("lk-export-tariff-intel");
  assert.equal(bondStatus?.bondedLovelace, "50000000");
  assert.equal(bondStatus?.accruedRevenueLovelace, "2000000");
  assert.equal(bondStatus?.active, true);
});
