import cors from "cors";
import express, { type Express } from "express";
import { z } from "zod";
import {
  DEFAULT_REVENUE_SPLIT_BPS,
  DEMO_ADDRESSES,
  DEMO_CATALOG,
  HTTP_HEADERS,
  MockCardanoAdapter,
  assertValidSplitBps,
  type CardanoAdapter,
  type DatasetEndpoint,
  type MidnightAdapter,
  type SlaBondStatus,
} from "@zk-turnover/contracts-spec";
import { loadGatewayConfig, type GatewayConfig } from "./config.js";
import { Ed25519ReceiptSigner, verifyDeliveryReceipt } from "./crypto/receiptSigner.js";
import { SqliteGatewayStore } from "./store/gatewayStore.js";
import { buildEnrichedEndpointPayload } from "./data/feedPayloads.js";
import {
  createVeil402GateMiddleware,
  type VerifiedGateContext,
} from "./middleware/x402Gate.js";
import {
  GatewayCredentialManager,
  type BusinessPassPresetId,
} from "./agent/credentialManager.js";
import {
  AutonomousResearchAgent,
  BudgetCapExceededError,
} from "./agent/researchAgent.js";

export interface GatewayRuntimeAdapters {
  midnight: MidnightAdapter;
  cardano: CardanoAdapter;
}

export interface CreateGatewayAppOptions {
  env?: Record<string, string | undefined>;
  sqlitePath?: string;
  adapters?: GatewayRuntimeAdapters;
  resolveAdapters?: (env: Record<string, string | undefined>) => GatewayRuntimeAdapters;
}

const prepareSchema = z.object({
  endpointId: z.string().min(2),
  payerAddress: z.string().min(10).optional(),
  presetId: z.enum(["licensed-sme", "academic-researcher", "us-only"]).optional(),
  autoSignMock: z.boolean().optional(),
});

const agentResearchSchema = z.object({
  question: z.string().min(3).max(2000),
  maxBudgetLovelace: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .optional(),
});

const providerRegisterSchema = z.object({
  endpointId: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/, "endpointId must contain only lowercase letters, numbers, and hyphens"),
  name: z.string().min(3).max(120),
  category: z.string().min(2).max(80),
  description: z.string().min(5).max(500),
  providerName: z.string().min(2).max(120),
  priceLovelace: z.string().regex(/^[1-9][0-9]*$/),
  policy: z.object({
    minTier: z.number().int().min(0).max(5),
    allowedJurisdictionMask: z.number().int().min(1),
    maxCallsPerEpoch: z.number().int().min(1).max(100_000),
  }),
  ownerAddress: z.string().min(10),
  operatorAddress: z.string().min(10),
  splitBps: z.tuple([z.number().int(), z.number().int(), z.number().int()]).optional(),
  slaBondLovelace: z.string().regex(/^[1-9][0-9]*$/),
});

const slaRefundSchema = z.object({
  callerAddress: z.string().min(10),
  refundLovelace: z.string().regex(/^[1-9][0-9]*$/),
  breachReason: z.string().min(3).max(300),
  originalTxHash: z.string().min(6),
});

function renderGatewayStatusHtml(params: {
  midnightMode: string;
  cardanoMode: string;
  endpointsCount: number;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Veil402 API Gateway</title>
  <style>
    body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background:#09090B; color:#FAFAFA; padding:32px 20px; }
    .wrap { max-width:920px; margin:0 auto; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:600; background:#064E3B; color:#34D399; border:1px solid #065F46; }
    h1 { margin:12px 0 6px; font-size:28px; }
    p { color:#A1A1AA; line-height:1.5; }
    .card { background:#111114; border:1px solid #27272A; border-radius:12px; padding:18px; margin-top:18px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; margin-top:12px; }
    a { color:#34D399; text-decoration:none; font-family:ui-monospace,monospace; font-size:13px; }
    a:hover { text-decoration:underline; }
    button { background:#10B981; color:#042F2E; border:0; border-radius:8px; padding:10px 14px; font-weight:600; cursor:pointer; margin:6px 8px 6px 0; }
    button.sec { background:#18181B; color:#FAFAFA; border:1px solid #3F3F46; }
    button:hover { opacity:0.9; }
    pre { background:#050507; border:1px solid #27272A; border-radius:8px; padding:14px; overflow:auto; max-height:380px; font-size:12px; color:#E4E4E7; margin-top:12px; }
    code { font-family:ui-monospace,monospace; color:#34D399; }
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">ONLINE · Midnight: ${params.midnightMode} · Cardano: ${params.cardanoMode} · ${params.endpointsCount} Endpoints</span>
    <h1>Veil402 API Gateway</h1>
    <p>Backend x402 + Midnight ZK Gateway &amp; Autonomous AI Agent running on port 4000. Run <code>npm run dev:web</code> for the full React Web Portal on <code>http://localhost:3000</code>.</p>

    <div class="card">
      <strong>REST &amp; Verification Endpoints</strong>
      <div class="grid">
        <a href="/api/health">GET /api/health</a>
        <a href="/api/catalog">GET /api/catalog</a>
        <a href="/api/provider/bonds">GET /api/provider/bonds</a>
        <a href="/api/receipts">GET /api/receipts</a>
      </div>
    </div>

    <div class="card">
      <strong>Interactive Gateway Quick-Tests</strong><br/>
      <div style="margin-top:10px;">
        <button onclick="test402()">1. Test HTTP 402 Challenge</button>
        <button onclick="runPaid()">2. Run Paid Query (ZK + x402)</button>
        <button class="sec" onclick="runAgent()">3. Run AI Research Agent</button>
      </div>
      <pre id="out">Click a button above to test the live Gateway endpoints...</pre>
    </div>
  </div>
  <script>
    const out = document.getElementById("out");
    function show(label, status, data) {
      out.textContent = label + " (HTTP " + status + ")\\n\\n" + JSON.stringify(data, null, 2);
    }
    async function test402() {
      out.textContent = "Requesting /api/query/lk-export-tariff-intel without payment...";
      const res = await fetch("/api/query/lk-export-tariff-intel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } })
      });
      show("Unpaid HTTP 402 Challenge", res.status, await res.json());
    }
    async function runPaid() {
      out.textContent = "Step 1/2: Preparing Midnight ZK proof & Cardano x402 tx...";
      const prepRes = await fetch("/api/x402/prepare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpointId: "lk-export-tariff-intel" })
      });
      const prep = await prepRes.json();
      if (!prepRes.ok) return show("Prepare Failed", prepRes.status, prep);
      out.textContent = "Step 2/2: Submitting verified query...";
      const res = await fetch("/api/query/lk-export-tariff-intel", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "payment-signature": prep.unsignedTxCbor,
          "x-midnight-zk-proof": prep.zkProofHex,
          "x-midnight-nullifier": prep.nullifierHash,
          "x-midnight-policy-id": prep.policyId
        },
        body: JSON.stringify({ params: { commodity: "cinnamon", destination: "EU" } })
      });
      show("Verified Query + Settlement", res.status, await res.json());
    }
    async function runAgent() {
      out.textContent = "Running Autonomous AI Research Agent across gated endpoints...";
      const res = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: "Compare EU tariff risk for Ceylon cinnamon vs black tea and check counterparty risk for Serendib Spices Ltd",
          maxBudgetLovelace: "10000000"
        })
      });
      show("Autonomous AI Research Agent", res.status, await res.json());
    }
  </script>
</body>
</html>`;
}

export function createGatewayApp(options: CreateGatewayAppOptions = {}) {
  const envOverrides: Record<string, string | undefined> = {
    ...(options.env ?? {}),
  };
  if (options.sqlitePath) {
    envOverrides["SQLITE_PATH"] = options.sqlitePath;
  }

  const config: GatewayConfig = loadGatewayConfig(envOverrides);
  const adapters = options.adapters ?? options.resolveAdapters!( { ...process.env, ...envOverrides });
  const store = new SqliteGatewayStore(config.sqlitePath);
  store.seedEndpoints(DEMO_CATALOG);

  const receiptSigner = new Ed25519ReceiptSigner(config.receiptPrivateKeyPem);
  const credentials = new GatewayCredentialManager();
  let resolvedBaseUrl = config.baseUrl;

  const agent = new AutonomousResearchAgent({
    config,
    midnight: adapters.midnight,
    cardano: adapters.cardano,
    store,
    credentials,
    getBaseUrl: () => resolvedBaseUrl,
  });

  const veil402Gate = createVeil402GateMiddleware({
    midnight: adapters.midnight,
    cardano: adapters.cardano,
    store,
    receiptSigner,
    buildPayload: buildEnrichedEndpointPayload,
  });

  const app: Express = express();
  app.use(
    cors({
      origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
      exposedHeaders: [
        HTTP_HEADERS.PAYMENT_REQUIRED,
        HTTP_HEADERS.RECEIPT_TX_HASH,
        "x-veil402-receipt",
      ],
    }),
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/", (req, res) => {
    const endpoints = store.listEndpoints();
    if (req.accepts(["html", "json"]) === "html") {
      res.type("html").send(
        renderGatewayStatusHtml({
          midnightMode: adapters.midnight.mode,
          cardanoMode: adapters.cardano.mode,
          endpointsCount: endpoints.length,
        }),
      );
      return;
    }

    res.json({
      ok: true,
      service: "veil402-api-gateway",
      adapters: {
        midnight: adapters.midnight.mode,
        cardano: adapters.cardano.mode,
      },
      endpoints: [
        "GET /api/health",
        "GET /api/catalog",
        "POST /api/x402/prepare",
        "POST /api/query/:endpointId",
        "POST /api/agent/research",
        "POST /api/agent/research/stream",
        "POST /api/provider/endpoints",
        "GET /api/provider/bonds",
        "POST /api/provider/settle/:endpointId",
        "GET /api/receipts",
      ],
      webPortalHint: "Run npm run dev:web for the React UI on http://localhost:3000",
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "veil402-api-gateway",
      switchboard: config.switchboard,
      adapters: {
        midnight: adapters.midnight.mode,
        cardano: adapters.cardano.mode,
      },
      endpointsCount: store.listEndpoints().length,
      nullifiersLogged: store.countNullifiers(),
      receiptPublicKeyPem: receiptSigner.publicKeyPem,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/catalog", (_req, res) => {
    res.json(store.listEndpoints());
  });

  app.get("/api/catalog/:endpointId", (req, res) => {
    const endpointId = req.params["endpointId"];
    const endpoint = endpointId ? store.getEndpoint(endpointId) : undefined;
    if (!endpoint) {
      res.status(404).json({ error: "ENDPOINT_NOT_FOUND" });
      return;
    }
    res.json(endpoint);
  });

  app.post("/api/x402/prepare", async (req, res) => {
    const parsed = prepareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_PREPARE_REQUEST", issues: parsed.error.issues });
      return;
    }

    const endpoint = store.getEndpoint(parsed.data.endpointId);
    if (!endpoint) {
      res.status(404).json({ error: "ENDPOINT_NOT_FOUND" });
      return;
    }

    const presetId: BusinessPassPresetId = parsed.data.presetId ?? "licensed-sme";
    const payerAddress = parsed.data.payerAddress ?? DEMO_ADDRESSES.DEMO_BUYER_PREPROD;

    try {
      const zkProof = await credentials.generateProofForEndpoint({
        midnight: adapters.midnight,
        endpointId: endpoint.endpointId,
        policy: endpoint.policy,
        presetId,
      });

      const unsigned = await adapters.cardano.buildX402PaymentTx({
        endpointId: endpoint.endpointId,
        toScriptAddress: endpoint.cardanoVaultScriptAddress,
        amountLovelace: endpoint.priceLovelace,
        payerAddress,
        nullifierHash: zkProof.nullifierHash,
        policyId: endpoint.policy.policyId,
        splitBps: endpoint.splitBps,
      });

      const shouldAutoSignMock =
        adapters.cardano.mode === "mock" && parsed.data.autoSignMock !== false;
      const preparedCbor = shouldAutoSignMock
        ? MockCardanoAdapter.mockSignTx(unsigned.unsignedTxCbor, payerAddress)
        : unsigned.unsignedTxCbor;

      res.json({
        unsignedTxCbor: preparedCbor,
        zkProofHex: zkProof.proofHex,
        nullifierHash: zkProof.nullifierHash,
        policyId: zkProof.policyId,
        issuerMerkleRoot: zkProof.issuerMerkleRoot,
        estimatedFeeLovelace: unsigned.estimatedFeeLovelace,
        metadataAttached: unsigned.metadataAttached,
        cardanoMode: adapters.cardano.mode,
        midnightMode: adapters.midnight.mode,
        proof: zkProof,
      });
    } catch (err) {
      res.status(403).json({
        error: "ZK_ELIGIBILITY_FAILED",
        message: err instanceof Error ? err.message : "Failed to prepare ZK proof",
      });
    }
  });

  app.post(
    "/api/query/:endpointId",
    veil402Gate((req) => {
      const id = req.params["endpointId"];
      return id ? store.getEndpoint(id) : undefined;
    }),
    (_req, res) => {
      const ctx = (res.locals as { veil402: VerifiedGateContext }).veil402;
      res.json(ctx.responsePayload);
    },
  );

  app.post("/api/agent/research", async (req, res) => {
    const parsed = agentResearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_AGENT_REQUEST", issues: parsed.error.issues });
      return;
    }

    try {
      const response = await agent.runResearch(parsed.data);
      res.json(response);
    } catch (err) {
      if (err instanceof BudgetCapExceededError) {
        res.status(402).json({ error: "BUDGET_EXCEEDED", message: err.message });
        return;
      }
      res.status(500).json({
        error: "AGENT_EXECUTION_ERROR",
        message: err instanceof Error ? err.message : "Autonomous agent failed",
      });
    }
  });

  app.post("/api/agent/research/stream", async (req, res) => {
    const parsed = agentResearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_AGENT_REQUEST", issues: parsed.error.issues });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: unknown) => {
      if (!closed) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      await agent.runResearch(parsed.data, writeEvent);
    } catch (err) {
      writeEvent({
        type: "ERROR",
        message: err instanceof Error ? err.message : "Agent stream error",
        timestamp: Date.now(),
      });
    } finally {
      if (!closed) {
        res.end();
      }
    }
  });

  app.post("/api/provider/endpoints", async (req, res) => {
    const parsed = providerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_PROVIDER_INPUT", issues: parsed.error.issues });
      return;
    }

    const input = parsed.data;
    const splitBps = input.splitBps ?? DEFAULT_REVENUE_SPLIT_BPS;
    try {
      assertValidSplitBps(splitBps);
    } catch (err) {
      res.status(400).json({
        error: "INVALID_SPLIT_BPS",
        message: err instanceof Error ? err.message : "Invalid revenue split",
      });
      return;
    }

    if (store.getEndpoint(input.endpointId)) {
      res.status(409).json({
        error: "ENDPOINT_ALREADY_EXISTS",
        message: `Endpoint "${input.endpointId}" already exists`,
      });
      return;
    }

    await adapters.cardano.buildPostSlaBondTx({
      endpointId: input.endpointId,
      providerAddress: input.ownerAddress,
      bondLovelace: input.slaBondLovelace,
      splitBps,
    });

    const endpoint: DatasetEndpoint = {
      endpointId: input.endpointId,
      name: input.name,
      category: input.category,
      description: input.description,
      providerName: input.providerName,
      priceLovelace: input.priceLovelace,
      assetUnit: "lovelace",
      policy: {
        ...input.policy,
        policyId: `pol-${input.endpointId}`,
      },
      cardanoVaultScriptAddress: config.vaultScriptAddress,
      ownerAddress: input.ownerAddress,
      operatorAddress: input.operatorAddress,
      protocolAddress: config.protocolTreasuryAddress,
      splitBps,
      slaBondLovelace: input.slaBondLovelace,
      slaBacked: BigInt(input.slaBondLovelace) > 0n,
      sampleParams: {
        query: "Custom lookup parameter",
        region: "LK / EU",
      },
    };

    store.insertEndpoint(endpoint);
    res.status(201).json(endpoint);
  });

  app.get("/api/provider/bonds", async (_req, res) => {
    const endpoints = store.listEndpoints();
    const statuses: SlaBondStatus[] = [];
    for (const ep of endpoints) {
      const status = await adapters.cardano.getSlaBondStatus(ep.endpointId);
      if (status) statuses.push(status);
    }
    res.json(statuses);
  });

  app.post("/api/provider/settle/:endpointId", async (req, res) => {
    const endpointId = req.params["endpointId"];
    if (!endpointId || !store.getEndpoint(endpointId)) {
      res.status(404).json({ error: "ENDPOINT_NOT_FOUND" });
      return;
    }

    const before = await adapters.cardano.getSlaBondStatus(endpointId);
    const settledLovelace = before?.accruedRevenueLovelace ?? "0";
    await adapters.cardano.buildSettleSplitTx(endpointId);
    const after = await adapters.cardano.getSlaBondStatus(endpointId);

    res.json({
      settledLovelace,
      txHash: after?.lastTxHash ?? "",
      explorerUrl: after?.explorerUrl ?? "",
    });
  });

  app.post("/api/provider/refund/:endpointId", async (req, res) => {
    const endpointId = req.params["endpointId"];
    if (!endpointId || !store.getEndpoint(endpointId)) {
      res.status(404).json({ error: "ENDPOINT_NOT_FOUND" });
      return;
    }
    const parsed = slaRefundSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REFUND_REQUEST", issues: parsed.error.issues });
      return;
    }

    try {
      const tx = await adapters.cardano.buildSlaRefundTx({
        endpointId,
        ...parsed.data,
      });
      const bondStatus = await adapters.cardano.getSlaBondStatus(endpointId);
      res.json({
        refunded: true,
        unsignedTxCbor: tx.unsignedTxCbor,
        metadataAttached: tx.metadataAttached,
        bondStatus,
      });
    } catch (err) {
      res.status(400).json({
        error: "SLA_REFUND_REJECTED",
        message: err instanceof Error ? err.message : "SLA refund failed",
      });
    }
  });

  app.get("/api/receipts", (req, res) => {
    const rawLimit = Number(req.query["limit"] ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, rawLimit), 100) : 25;
    res.json({ receipts: store.listReceipts(limit) });
  });

  app.get("/api/receipts/:nullifierHash", (req, res) => {
    const hash = req.params["nullifierHash"];
    const record = hash ? store.getReceipt(hash) : undefined;
    if (!record) {
      res.status(404).json({ error: "RECEIPT_NOT_FOUND" });
      return;
    }
    res.json({
      ...record,
      signatureValid: verifyDeliveryReceipt(record.receipt),
    });
  });

  app.post("/api/receipts/:nullifierHash/verify", (req, res) => {
    const hash = req.params["nullifierHash"];
    const record = hash ? store.getReceipt(hash) : undefined;
    if (!record) {
      res.status(404).json({ error: "RECEIPT_NOT_FOUND" });
      return;
    }
    res.json({
      valid: verifyDeliveryReceipt(record.receipt),
      nullifierHash: record.nullifierHash,
      endpointId: record.endpointId,
      cardanoTxHash: record.cardanoTxHash,
      explorerUrl: record.explorerUrl,
      receipt: record.receipt,
    });
  });

  return {
    app,
    config,
    adapters,
    store,
    receiptSigner,
    agent,
    setBaseUrl: (url: string) => {
      resolvedBaseUrl = url;
    },
  };
}
