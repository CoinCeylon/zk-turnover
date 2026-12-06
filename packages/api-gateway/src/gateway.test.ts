import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  DEMO_ADDRESSES,
  DEMO_CATALOG,
  HTTP_HEADERS,
  MockCardanoAdapter,
  MockMidnightAdapter,
  getCurrentEpochDay,
  utf8ToHex,
  type AgentResearchResponse,
  type DatasetEndpoint,
  type Http402ChallengePayload,
  type QuerySuccessResponse,
  type SlaBondStatus,
} from "@zk-turnover/contracts-spec";
import { createGatewayApp } from "./server.js";
import type { AgentSseEvent } from "./agent/researchAgent.js";

describe("zk-turnover API Gateway & Autonomous AI Agent", () => {
  let runtime: ReturnType<typeof createGatewayApp>;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    runtime = createGatewayApp({
      sqlitePath: ":memory:",
      adapters: {
        midnight: new MockMidnightAdapter(),
        cardano: new MockCardanoAdapter(),
      },
      env: {
        GATEWAY_MODE: "mock",
        MIDNIGHT_MODE: "mock",
        CARDANO_MODE: "mock",
        AI_AGENT_API_KEY: "",
      },
    });

    await new Promise<void>((resolve) => {
      server = runtime.app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        runtime.setBaseUrl(baseUrl);
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    runtime.store.close();
  });

  it("serves interactive HTML status console and JSON summary on GET /", async () => {
    const htmlRes = await fetch(`${baseUrl}/`, {
      headers: { accept: "text/html" },
    });
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes("Veil402 API Gateway"));
    assert.ok(html.includes("/api/query/lk-export-tariff-intel"));

    const jsonRes = await fetch(`${baseUrl}/`, {
      headers: { accept: "application/json" },
    });
    assert.equal(jsonRes.status, 200);
    const body = (await jsonRes.json()) as { ok: boolean; service: string; webPortalHint: string };
    assert.equal(body.ok, true);
    assert.equal(body.service, "veil402-api-gateway");
    assert.ok(body.webPortalHint.includes("dev:web"));
  });

  it("serves health check and DEMO_CATALOG array", async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; endpointsCount: number };
    assert.equal(health.ok, true);
    assert.equal(health.endpointsCount, DEMO_CATALOG.length);

    const catalogRes = await fetch(`${baseUrl}/api/catalog`);
    assert.equal(catalogRes.status, 200);
    const catalog = (await catalogRes.json()) as DatasetEndpoint[];
    assert.ok(Array.isArray(catalog));
    assert.deepEqual(
      catalog.map((e) => e.endpointId),
      DEMO_CATALOG.map((e) => e.endpointId),
    );
  });

  it("returns HTTP 402 with Http402ChallengePayload and payment-required header when unpaid", async () => {
    const res = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } }),
    });

    assert.equal(res.status, 402);
    const expose = res.headers.get("access-control-expose-headers") ?? "";
    assert.ok(expose.includes(HTTP_HEADERS.PAYMENT_REQUIRED));
    assert.ok(expose.includes(HTTP_HEADERS.RECEIPT_TX_HASH));

    const headerRaw = res.headers.get(HTTP_HEADERS.PAYMENT_REQUIRED);
    assert.ok(headerRaw);
    const decoded = JSON.parse(
      Buffer.from(headerRaw, "base64").toString("utf8"),
    ) as Http402ChallengePayload;

    const body = (await res.json()) as Http402ChallengePayload;
    assert.equal(body.status, 402);
    assert.equal(body.payment.amountLovelace, "2000000");
    assert.equal(decoded.privacy.policy.policyId, body.privacy.policy.policyId);
  });

  it("completes prepare -> query -> receipt verification flow and blocks replay", async () => {
    const prepRes = await fetch(`${baseUrl}/api/x402/prepare`, {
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

    const headers = {
      "content-type": "application/json",
      [HTTP_HEADERS.PAYMENT_SIGNATURE]: prepared.unsignedTxCbor,
      [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: prepared.zkProofHex,
      [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: prepared.nullifierHash,
      [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: prepared.policyId,
    };

    const queryRes = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers,
      body: JSON.stringify({ params: { commodity: "tea", destination: "EU" } }),
    });
    assert.equal(queryRes.status, 200);
    const body = (await queryRes.json()) as QuerySuccessResponse;
    assert.equal(body.status, 200);
    assert.equal(body.endpointId, "lk-export-tariff-intel");
    assert.equal(body.advancedTrace.midnightProof.identityExposed, false);
    assert.equal(
      queryRes.headers.get(HTTP_HEADERS.RECEIPT_TX_HASH),
      body.advancedTrace.cardanoSettlement.txHash,
    );

    const verifyRes = await fetch(
      `${baseUrl}/api/receipts/${encodeURIComponent(prepared.nullifierHash)}/verify`,
      { method: "POST" },
    );
    assert.equal(verifyRes.status, 200);
    const verifyBody = (await verifyRes.json()) as { valid: boolean; cardanoTxHash: string };
    assert.equal(verifyBody.valid, true);
    assert.equal(verifyBody.cardanoTxHash, body.advancedTrace.cardanoSettlement.txHash);

    const replayRes = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers,
      body: JSON.stringify({ params: { commodity: "tea", destination: "EU" } }),
    });
    assert.equal(replayRes.status, 403);
    const replayBody = (await replayRes.json()) as { error: string };
    assert.equal(replayBody.error, "NULLIFIER_REPLAY");
  });

  it("accepts JSON, Base64, and Hex-encoded ZkAccessProofPayload headers", async () => {
    const endpoint = DEMO_CATALOG[2]!;
    const epoch = getCurrentEpochDay();
    const issued = await runtime.adapters.midnight.issueDemoCredential({
      orgDisplayName: "Moratuwa Legal Lab",
      licenseTier: 1,
      jurisdictionMask: 1,
      expiryEpoch: epoch + 30,
    });

    const encodings = ["json", "base64", "hex"] as const;
    for (let idx = 0; idx < encodings.length; idx++) {
      const encoding = encodings[idx]!;
      const proof = await runtime.adapters.midnight.generateAccessProof({
        credential: issued.credential,
        endpointId: endpoint.endpointId,
        policy: endpoint.policy,
        currentEpoch: epoch,
        callIndex: idx,
      });

      const unsigned = await runtime.adapters.cardano.buildX402PaymentTx({
        endpointId: endpoint.endpointId,
        toScriptAddress: endpoint.cardanoVaultScriptAddress,
        amountLovelace: endpoint.priceLovelace,
        payerAddress: DEMO_ADDRESSES.DEMO_BUYER_PREPROD,
        nullifierHash: proof.nullifierHash,
        policyId: endpoint.policy.policyId,
        splitBps: endpoint.splitBps,
      });
      const signed = MockCardanoAdapter.mockSignTx(unsigned.unsignedTxCbor);

      const jsonStr = JSON.stringify(proof);
      const encodedHeader =
        encoding === "json"
          ? jsonStr
          : encoding === "base64"
            ? Buffer.from(jsonStr, "utf8").toString("base64")
            : Buffer.from(jsonStr, "utf8").toString("hex");

      const res = await fetch(`${baseUrl}/api/query/${endpoint.endpointId}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [HTTP_HEADERS.PAYMENT_SIGNATURE]: signed,
          [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: encodedHeader,
        },
        body: JSON.stringify({ params: { topic: "PDPA" } }),
      });
      assert.equal(res.status, 200, `Failed for ${encoding} header format`);
    }
  });

  it("enforces Business Pass tier and jurisdiction policies during /api/x402/prepare", async () => {
    const legalPass = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: "licensed-legal-ai-brief",
        presetId: "academic-researcher",
      }),
    });
    assert.equal(legalPass.status, 200);

    const exportFail = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: "lk-export-tariff-intel",
        presetId: "academic-researcher",
      }),
    });
    assert.equal(exportFail.status, 403);

    const usFail = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: "lk-export-tariff-intel",
        presetId: "us-only",
      }),
    });
    assert.equal(usFail.status, 403);
  });

  it("rejects tampered nullifier linkage, unsigned transactions, and underpayments with 402", async () => {
    const prep1 = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpointId: "lk-export-tariff-intel" }),
    });
    const p1 = (await prep1.json()) as {
      unsignedTxCbor: string;
      zkProofHex: string;
      nullifierHash: string;
      policyId: string;
    };
    const tamperedEnv = JSON.parse(
      Buffer.from(p1.unsignedTxCbor, "hex").toString("utf8"),
    ) as Record<string, unknown>;
    tamperedEnv["nullifierHash"] = "a".repeat(64);

    const tamperRes = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [HTTP_HEADERS.PAYMENT_SIGNATURE]: utf8ToHex(JSON.stringify(tamperedEnv)),
        [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: p1.zkProofHex,
        [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: p1.nullifierHash,
        [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: p1.policyId,
      },
      body: JSON.stringify({ params: {} }),
    });
    assert.equal(tamperRes.status, 402);
    assert.equal(((await tamperRes.json()) as { error: string }).error, "PROOF_PAYMENT_LINKAGE_MISMATCH");

    const prep2 = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpointId: "lk-export-tariff-intel", autoSignMock: false }),
    });
    const p2 = (await prep2.json()) as typeof p1;
    const unsignedRes = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [HTTP_HEADERS.PAYMENT_SIGNATURE]: p2.unsignedTxCbor,
        [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: p2.zkProofHex,
        [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: p2.nullifierHash,
        [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: p2.policyId,
      },
      body: JSON.stringify({ params: {} }),
    });
    assert.equal(unsignedRes.status, 402);

    const underEnv = JSON.parse(
      Buffer.from(p1.unsignedTxCbor, "hex").toString("utf8"),
    ) as Record<string, unknown>;
    underEnv["amountLovelace"] = "1000000";
    const underRes = await fetch(`${baseUrl}/api/query/lk-export-tariff-intel`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [HTTP_HEADERS.PAYMENT_SIGNATURE]: utf8ToHex(JSON.stringify(underEnv)),
        [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: p1.zkProofHex,
        [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: p1.nullifierHash,
        [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: p1.policyId,
      },
      body: JSON.stringify({ params: {} }),
    });
    assert.equal(underRes.status, 402);
  });

  it("handles provider endpoint registration, SLA bonds, dynamic 402 gating, and revenue payout", async () => {
    const badSplit = await fetch(`${baseUrl}/api/provider/endpoints`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: "bad-split-api",
        name: "Invalid Split",
        category: "Test",
        description: "Must fail split check",
        providerName: "Test Co",
        priceLovelace: "1000000",
        policy: { minTier: 1, allowedJurisdictionMask: 31, maxCallsPerEpoch: 10 },
        ownerAddress: DEMO_ADDRESSES.DATASET_OWNER_PREPROD,
        operatorAddress: DEMO_ADDRESSES.API_OPERATOR_PREPROD,
        splitBps: [5000, 1000, 500],
        slaBondLovelace: "10000000",
      }),
    });
    assert.equal(badSplit.status, 400);

    const createRes = await fetch(`${baseUrl}/api/provider/endpoints`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: "colombo-port-eta",
        name: "Colombo Port Berth Congestion Index",
        category: "Maritime Telemetry",
        description: "Live JCT/CICT/SAGT berth turnaround times",
        providerName: "Lanka Port Data",
        priceLovelace: "1200000",
        policy: { minTier: 1, allowedJurisdictionMask: 31, maxCallsPerEpoch: 40 },
        ownerAddress: DEMO_ADDRESSES.DATASET_OWNER_PREPROD,
        operatorAddress: DEMO_ADDRESSES.API_OPERATOR_PREPROD,
        splitBps: [7500, 2000, 500],
        slaBondLovelace: "30000000",
      }),
    });
    assert.equal(createRes.status, 201);

    const bondsRes = await fetch(`${baseUrl}/api/provider/bonds`);
    const bonds = (await bondsRes.json()) as SlaBondStatus[];
    assert.ok(bonds.some((b) => b.endpointId === "colombo-port-eta" && b.bondedLovelace === "30000000"));

    const unpaid = await fetch(`${baseUrl}/api/query/colombo-port-eta`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ params: {} }),
    });
    assert.equal(unpaid.status, 402);

    const prep = await fetch(`${baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpointId: "colombo-port-eta" }),
    });
    const p = (await prep.json()) as {
      unsignedTxCbor: string;
      zkProofHex: string;
      nullifierHash: string;
      policyId: string;
    };
    const paid = await fetch(`${baseUrl}/api/query/colombo-port-eta`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [HTTP_HEADERS.PAYMENT_SIGNATURE]: p.unsignedTxCbor,
        [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: p.zkProofHex,
        [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: p.nullifierHash,
        [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: p.policyId,
      },
      body: JSON.stringify({ params: { terminal: "CICT" } }),
    });
    assert.equal(paid.status, 200);

    const settleRes = await fetch(`${baseUrl}/api/provider/settle/colombo-port-eta`, {
      method: "POST",
    });
    assert.equal(settleRes.status, 200);
    const settled = (await settleRes.json()) as { settledLovelace: string; txHash: string };
    assert.equal(settled.settledLovelace, "1200000");
    assert.ok(settled.txHash.length > 0);
  });

  it("executes autonomous AI Research Agent HTTP 402 cycles (JSON + SSE) and enforces budget caps", async () => {
    const res = await fetch(`${baseUrl}/api/agent/research`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        question:
          "Compare EU tariff risk for Ceylon cinnamon vs black tea and check counterparty risk for Serendib Spices Ltd",
        maxBudgetLovelace: "10000000",
      }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as AgentResearchResponse;
    assert.equal(body.queriesExecuted, 3);
    assert.equal(body.totalSpentLovelace, "7000000");
    assert.equal(body.steps.length, 3);
    assert.equal(body.traces.length, 3);
    assert.ok(body.answerMarkdown.includes("Ceylon Cinnamon"));
    assert.ok(body.answerMarkdown.includes("Pure Ceylon Black Tea"));
    assert.ok(body.answerMarkdown.includes("Serendib Spices Ltd"));

    const nullifiers = new Set(body.traces.map((t) => t.midnightProof.nullifierHash));
    assert.equal(nullifiers.size, 3);
    for (const t of body.traces) {
      assert.equal(t.midnightProof.identityExposed, false);
    }

    const sseRes = await fetch(`${baseUrl}/api/agent/research/stream`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        question: "Check EU tariff rules and PDPA compliance for Ceylon cinnamon",
        maxBudgetLovelace: "10000000",
      }),
    });
    assert.equal(sseRes.status, 200);
    const sseText = await sseRes.text();
    const events = sseText
      .split("\n\n")
      .filter((chunk) => chunk.startsWith("data: "))
      .map((chunk) => JSON.parse(chunk.slice(6)) as AgentSseEvent);
    assert.ok(events.some((e) => e.type === "HTTP_402_CHALLENGE"));
    assert.ok(events.some((e) => e.type === "ZK_PROOF_READY"));
    assert.ok(events.some((e) => e.type === "CARDANO_SETTLED"));
    assert.ok(events.some((e) => e.type === "FINAL_ANSWER"));

    const capRes = await fetch(`${baseUrl}/api/agent/research`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        question: "Check EU tariff for cinnamon",
        maxBudgetLovelace: "1000000",
      }),
    });
    assert.equal(capRes.status, 402);
    const capBody = (await capRes.json()) as { error: string; message: string };
    assert.equal(capBody.error, "BUDGET_EXCEEDED");
  });
});
