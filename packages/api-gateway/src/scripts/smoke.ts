import assert from "node:assert/strict";
import {
  HTTP_HEADERS,
  utf8ToHex,
  type AgentResearchResponse,
  type DatasetEndpoint,
  type Http402ChallengePayload,
  type QuerySuccessResponse,
} from "@zk-turnover/contracts-spec";

const BASE_URL = (process.env["GATEWAY_BASE_URL"] ?? "http://127.0.0.1:4000").replace(/\/$/, "");

function pass(step: string, detail: string): void {
  console.log(`PASS | ${step} -> ${detail}`);
}

async function main(): Promise<void> {
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean; adapters: Record<string, string> };
  assert.equal(health.ok, true);
  pass("1. Health", JSON.stringify(health.adapters));

  const catalogRes = await fetch(`${BASE_URL}/api/catalog`);
  assert.equal(catalogRes.status, 200);
  const catalog = (await catalogRes.json()) as DatasetEndpoint[];
  assert.ok(Array.isArray(catalog) && catalog.length >= 3);
  pass("2. Catalog", `endpoints=${catalog.length}`);

  const unpaidRes = await fetch(`${BASE_URL}/api/query/lk-export-tariff-intel`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } }),
  });
  assert.equal(unpaidRes.status, 402);
  const challenge = (await unpaidRes.json()) as Http402ChallengePayload;
  assert.equal(challenge.status, 402);
  pass("3. HTTP 402 Challenge", `price=${challenge.payment.amountLovelace} lovelace`);

  const prepRes = await fetch(`${BASE_URL}/api/x402/prepare`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpointId: "lk-export-tariff-intel" }),
  });
  assert.equal(prepRes.status, 200);
  const prepared = (await prepRes.json()) as {
    unsignedTxCbor: string;
    zkProofHex: string;
    nullifierHash: string;
    policyId: string;
  };

  const paidHeaders = {
    "content-type": "application/json",
    [HTTP_HEADERS.PAYMENT_SIGNATURE]: prepared.unsignedTxCbor,
    [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: prepared.zkProofHex,
    [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: prepared.nullifierHash,
    [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: prepared.policyId,
  };

  const queryRes = await fetch(`${BASE_URL}/api/query/lk-export-tariff-intel`, {
    method: "POST",
    headers: paidHeaders,
    body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } }),
  });
  assert.equal(queryRes.status, 200);
  const queryBody = (await queryRes.json()) as QuerySuccessResponse;
  assert.equal(queryBody.status, 200);

  const verifyReceiptRes = await fetch(
    `${BASE_URL}/api/receipts/${encodeURIComponent(prepared.nullifierHash)}/verify`,
    { method: "POST" },
  );
  assert.equal(verifyReceiptRes.status, 200);
  const verifyBody = (await verifyReceiptRes.json()) as { valid: boolean };
  assert.equal(verifyBody.valid, true);
  pass("4. Paid Query + Ed25519 Receipt", `tx=${queryBody.advancedTrace.cardanoSettlement.txHash.slice(0, 16)}...`);

  const replayRes = await fetch(`${BASE_URL}/api/query/lk-export-tariff-intel`, {
    method: "POST",
    headers: paidHeaders,
    body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } }),
  });
  assert.equal(replayRes.status, 403);
  const replayBody = (await replayRes.json()) as { error: string };
  assert.equal(replayBody.error, "NULLIFIER_REPLAY");
  pass("5. Replay Attack Blocked", replayBody.error);

  const prep2Res = await fetch(`${BASE_URL}/api/x402/prepare`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpointId: "lk-export-tariff-intel" }),
  });
  assert.equal(prep2Res.status, 200);
  const prep2 = (await prep2Res.json()) as {
    unsignedTxCbor: string;
    zkProofHex: string;
    nullifierHash: string;
    policyId: string;
  };
  const decodedEnvelope = JSON.parse(
    Buffer.from(prep2.unsignedTxCbor, "hex").toString("utf8"),
  ) as Record<string, unknown>;
  decodedEnvelope["nullifierHash"] = "f".repeat(64);

  const tamperedRes = await fetch(`${BASE_URL}/api/query/lk-export-tariff-intel`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [HTTP_HEADERS.PAYMENT_SIGNATURE]: utf8ToHex(JSON.stringify(decodedEnvelope)),
      [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: prep2.zkProofHex,
      [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: prep2.nullifierHash,
      [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: prep2.policyId,
    },
    body: JSON.stringify({ params: { commodity: "cinnamon" } }),
  });
  assert.equal(tamperedRes.status, 402);
  const tamperedBody = (await tamperedRes.json()) as { error: string };
  assert.equal(tamperedBody.error, "PROOF_PAYMENT_LINKAGE_MISMATCH");
  pass("6. Tampered Linkage Rejected", tamperedBody.error);

  const agentRes = await fetch(`${BASE_URL}/api/agent/research`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question:
        "Compare EU tariff risk for Ceylon cinnamon vs black tea and check counterparty risk for Serendib Spices Ltd",
      maxBudgetLovelace: "10000000",
    }),
  });
  assert.equal(agentRes.status, 200);
  const agentBody = (await agentRes.json()) as AgentResearchResponse;
  assert.ok(agentBody.queriesExecuted >= 3);
  pass(
    "7. Autonomous AI Research Agent",
    `queries=${agentBody.queriesExecuted} spent=${agentBody.totalSpentLovelace} lovelace`,
  );

  console.log("\nALL 7 ZK-TURNOVER API GATEWAY SMOKE CHECKS PASSED.");
}

main().catch((err) => {
  console.error("SMOKE CHECK FAILED:", err);
  process.exit(1);
});
