import {
  buildDemoEndpointPayload,
  DEMO_ADDRESSES,
  DEMO_CATALOG,
  getCurrentEpochDay,
  HTTP_HEADERS,
  JURISDICTION_FLAGS,
  LICENSE_TIERS,
  lovelaceToAdaString,
  MockCardanoAdapter,
  MockGatewayClient,
  MockMidnightAdapter,
  readSwitchboardConfig,
  type AdvancedVerificationTrace,
  type AgentResearchRequest,
  type AgentResearchResponse,
  type ComplianceCredential,
  type DatasetEndpoint,
  type GatewayClient,
  type Http402ChallengePayload,
  type ProviderRegistrationInput,
  type QueryRequestPayload,
  type QuerySuccessResponse,
  type SlaBondStatus,
} from "@zk-turnover/contracts-spec";

export type BusinessPassPresetId = "licensed-sme" | "academic-researcher" | "us-only";

export interface BusinessPassPreset {
  id: BusinessPassPresetId;
  label: string;
  tierLabel: string;
  regionsLabel: string;
  description: string;
}

export const BUSINESS_PASS_PRESETS: readonly BusinessPassPreset[] = [
  {
    id: "licensed-sme",
    label: "Licensed Business (LK + EU)",
    tierLabel: "Tier 2 · Licensed Business",
    regionsLabel: "LK, EU",
    description: "Default verified business pass — passes all 3 commercial data feeds privately.",
  },
  {
    id: "academic-researcher",
    label: "Academic Researcher (LK)",
    tierLabel: "Tier 1 · Academic",
    regionsLabel: "LK",
    description: "Passes PDPA Legal AI (Tier 1); rejected privately on Tier 2 export/risk feeds.",
  },
  {
    id: "us-only",
    label: "Enterprise Desk (US Only)",
    tierLabel: "Tier 3 · Enterprise",
    regionsLabel: "US",
    description: "Passes global risk/legal feeds; rejected privately on LK/EU/UK export tariff feed.",
  },
];

export interface VeilWebClient extends GatewayClient {
  readonly baseUrl: string;
  getActivePassPreset(): BusinessPassPreset;
  getActiveCredentialSummary(): {
    orgDisplayName: string;
    tierLabel: string;
    regionsLabel: string;
    revoked: boolean;
  };
  switchBusinessPass(presetId: BusinessPassPresetId): Promise<void>;
  getAllBondStatuses(): Promise<SlaBondStatus[]>;
  settleEndpointPayout(endpointId: string): Promise<{ settledLovelace: string; txHash: string }>;
}

/**
 * Rich browser-safe mock client wrapping `@zk-turnover/contracts-spec` adapters so
 * switching Business Pass presets, publishing feeds, and settling Aiken payouts all
 * behave dynamically in mock mode before Member 1/2/3 flip to live.
 */
class InteractiveMockVeilClient implements VeilWebClient {
  readonly mode = "mock" as const;
  readonly baseUrl = "mock://local-contracts-spec";

  private readonly midnight = new MockMidnightAdapter();
  private readonly cardano = new MockCardanoAdapter();
  private readonly baseGateway: MockGatewayClient;
  private readonly callCounters = new Map<string, number>();
  private readonly endpoints: DatasetEndpoint[];
  private activePresetId: BusinessPassPresetId = "licensed-sme";
  private activeCredential: ComplianceCredential;

  constructor() {
    this.baseGateway = new MockGatewayClient(this.midnight, this.cardano);
    this.endpoints = DEMO_CATALOG.map((ep) => ({
      ...ep,
      policy: { ...ep.policy },
      sampleParams: { ...ep.sampleParams },
    }));
    this.activeCredential = this.midnight.getDemoCredential();
  }

  getActivePassPreset(): BusinessPassPreset {
    return (
      BUSINESS_PASS_PRESETS.find((p) => p.id === this.activePresetId) ?? BUSINESS_PASS_PRESETS[0]!
    );
  }

  getActiveCredentialSummary() {
    const preset = this.getActivePassPreset();
    return {
      orgDisplayName: this.activeCredential.orgDisplayName,
      tierLabel: preset.tierLabel,
      regionsLabel: preset.regionsLabel,
      revoked: this.activeCredential.revoked,
    };
  }

  async switchBusinessPass(presetId: BusinessPassPresetId): Promise<void> {
    this.activePresetId = presetId;
    const expiryEpoch = getCurrentEpochDay() + 365;

    if (presetId === "licensed-sme") {
      this.activeCredential = this.midnight.getDemoCredential();
      return;
    }

    if (presetId === "academic-researcher") {
      const issued = await this.midnight.issueDemoCredential({
        orgDisplayName: "University of Kelaniya Research Lab",
        licenseTier: LICENSE_TIERS.ACADEMIC_RESEARCHER,
        jurisdictionMask: JURISDICTION_FLAGS.LK,
        expiryEpoch,
      });
      this.activeCredential = issued.credential;
      return;
    }

    const issued = await this.midnight.issueDemoCredential({
      orgDisplayName: "North America Commodities Desk",
      licenseTier: LICENSE_TIERS.ENTERPRISE_REGULATED,
      jurisdictionMask: JURISDICTION_FLAGS.US,
      expiryEpoch,
    });
    this.activeCredential = issued.credential;
  }

  async listCatalog(): Promise<readonly DatasetEndpoint[]> {
    return this.endpoints.map((ep) => ({
      ...ep,
      policy: { ...ep.policy },
      sampleParams: { ...ep.sampleParams },
    }));
  }

  async requestChallenge(endpointId: string): Promise<Http402ChallengePayload> {
    const endpoint = this.findEndpoint(endpointId);
    const currentEpoch = getCurrentEpochDay();
    const issuerMerkleRoot = await this.midnight.getIssuerMerkleRoot();

    return {
      status: 402,
      error: "PAYMENT_AND_ZK_PROOF_REQUIRED",
      message: `Provide a Midnight ZK proof for policy ${endpoint.policy.policyId} and Cardano x402 payment of ${lovelaceToAdaString(endpoint.priceLovelace)}.`,
      payment: {
        scheme: "cardano-eutxo-x402",
        network: "cardano-preprod",
        asset: endpoint.assetUnit,
        amountLovelace: endpoint.priceLovelace,
        payToAddress: endpoint.cardanoVaultScriptAddress,
        endpointId: endpoint.endpointId,
        splitBps: endpoint.splitBps,
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
      privacy: {
        network: "midnight-testnet",
        policy: endpoint.policy,
        currentEpoch,
        issuerMerkleRoot,
      },
    };
  }

  async executeVerifiedQuery<TData = Record<string, unknown>>(
    request: QueryRequestPayload,
    options?: {
      payerAddress?: string;
      signTx?: (unsignedTxCbor: string) => Promise<string>;
    },
  ): Promise<QuerySuccessResponse<TData>> {
    const endpoint = this.findEndpoint(request.endpointId);
    const challenge = await this.requestChallenge(endpoint.endpointId);

    const counterKey = `${this.activeCredential.credentialId}:${endpoint.endpointId}:${challenge.privacy.currentEpoch}`;
    const callIndex = this.callCounters.get(counterKey) ?? 0;

    // 1. Run real Midnight mock circuit assertions using active Business Pass
    const zkProof = await this.midnight.generateAccessProof({
      credential: this.activeCredential,
      endpointId: endpoint.endpointId,
      policy: endpoint.policy,
      currentEpoch: challenge.privacy.currentEpoch,
      callIndex,
    });

    const verification = await this.midnight.verifyAccessProof(
      zkProof,
      endpoint.policy.policyId,
      challenge.privacy.currentEpoch,
    );
    if (!verification.valid) {
      throw new Error(`Access verification failed: ${verification.reason}`);
    }
    this.callCounters.set(counterKey, callIndex + 1);

    // 2. Build & settle deterministic Cardano x402 payment
    const payerAddress = options?.payerAddress ?? DEMO_ADDRESSES.DEMO_BUYER_PREPROD;
    const unsigned = await this.cardano.buildX402PaymentTx({
      endpointId: endpoint.endpointId,
      toScriptAddress: challenge.payment.payToAddress,
      amountLovelace: challenge.payment.amountLovelace,
      payerAddress,
      nullifierHash: zkProof.nullifierHash,
      policyId: endpoint.policy.policyId,
      splitBps: endpoint.splitBps,
    });

    const signedTxCbor = MockCardanoAdapter.mockSignTx(unsigned.unsignedTxCbor, payerAddress);
    const settlement = await this.cardano.verifyAndSubmitX402Tx({
      signedTxCbor,
      expectedLovelace: challenge.payment.amountLovelace,
      expectedScriptAddress: challenge.payment.payToAddress,
      endpointId: endpoint.endpointId,
      splitBps: endpoint.splitBps,
    });
    if (!settlement.valid) {
      throw new Error(`Payment settlement failed: ${settlement.reason}`);
    }

    const data = buildDemoEndpointPayload(endpoint.endpointId, request.params) as TData;
    const advancedTrace: AdvancedVerificationTrace = {
      http402Challenge: challenge,
      midnightProof: {
        policyId: zkProof.policyId,
        nullifierHash: zkProof.nullifierHash,
        issuerMerkleRoot: zkProof.issuerMerkleRoot,
        proofPreview: `${zkProof.proofHex.slice(0, 32)}...`,
        identityExposed: false,
        mode: "mock",
      },
      cardanoSettlement: {
        txHash: settlement.txHash,
        explorerUrl: settlement.explorerUrl,
        confirmationStatus: settlement.confirmationStatus,
        split: settlement.split,
        vaultScriptAddress: endpoint.cardanoVaultScriptAddress,
        mode: "mock",
      },
    };

    return {
      status: 200,
      endpointId: endpoint.endpointId,
      summaryBadge: `Eligibility verified · Identity hidden · Paid ${lovelaceToAdaString(endpoint.priceLovelace)}`,
      data,
      advancedTrace,
    };
  }

  async runAgentResearch(request: AgentResearchRequest): Promise<AgentResearchResponse> {
    const lower = request.question.toLowerCase();
    const targetIds: string[] = [];

    if (lower.includes("risk") || lower.includes("supplier") || lower.includes("sme") || lower.includes("sanction")) {
      targetIds.push("sme-credit-risk-snapshot");
    }
    if (lower.includes("tariff") || lower.includes("eu") || lower.includes("eudr") || lower.includes("cinnamon") || lower.includes("tea") || lower.includes("export")) {
      targetIds.push("lk-export-tariff-intel");
    }
    if (lower.includes("pdpa") || lower.includes("legal") || lower.includes("privacy") || lower.includes("law") || targetIds.length < 2) {
      if (!targetIds.includes("licensed-legal-ai-brief")) {
        targetIds.push("licensed-legal-ai-brief");
      }
    }
    if (targetIds.length === 1 && !targetIds.includes("lk-export-tariff-intel")) {
      targetIds.unshift("lk-export-tariff-intel");
    }

    const budgetCap = BigInt(request.maxBudgetLovelace ?? "10000000");
    const steps: AgentResearchResponse["steps"] = [];
    const traces: AdvancedVerificationTrace[] = [];
    let totalSpent = 0n;
    let stepNum = 1;

    for (const endpointId of targetIds) {
      const ep = this.findEndpoint(endpointId);
      const nextSpend = totalSpent + BigInt(ep.priceLovelace);
      if (nextSpend > budgetCap) {
        throw new Error(
          `Session budget cap (${lovelaceToAdaString(budgetCap)}) would be exceeded by ${ep.name} (${lovelaceToAdaString(ep.priceLovelace)}). Increase your cap to continue.`,
        );
      }

      const result = await this.executeVerifiedQuery({
        endpointId,
        params: { ...ep.sampleParams, topic: request.question },
      });

      totalSpent = nextSpend;
      traces.push(result.advancedTrace);
      steps.push({
        step: stepNum++,
        title: ep.name,
        detail: result.summaryBadge,
        status: "done",
        endpointId,
        txHash: result.advancedTrace.cardanoSettlement.txHash,
        explorerUrl: result.advancedTrace.cardanoSettlement.explorerUrl,
        nullifierHash: result.advancedTrace.midnightProof.nullifierHash,
      });
    }

    const usedRisk = targetIds.includes("sme-credit-risk-snapshot");
    const usedTrade = targetIds.includes("lk-export-tariff-intel");
    const answerMarkdown =
      usedRisk && !usedTrade
        ? "Counterparty PV-88421-LK holds an A- low-risk commercial rating with zero sanctions hits, zero active disputes, and a 29-day median B2B invoice settlement cycle. Under Sri Lanka PDPA Act No. 9 of 2022, private eligibility checks ensured the credit bureau never learned which organization ran the lookup."
        : usedTrade && usedRisk
          ? "Export shipments qualify for 0.0% EU GSP+ duty with plot-level EUDR geolocation (18.4h Colombo clearance), and counterparty PV-88421-LK passes commercial risk screening at Tier A- with zero sanctions flags — unlocked privately with zero corporate identity leaked."
          : "Ceylon exports to the EU qualify for 0.0% preferential duty under GSP+ when accompanied by plot-level EUDR origin geolocation. Under Sri Lanka PDPA Act No. 9 of 2022, private eligibility checks prevent corporate identity or raw personal records from being exposed to external commercial data providers.";

    return {
      question: request.question,
      answerMarkdown,
      totalSpentLovelace: totalSpent.toString(),
      queriesExecuted: traces.length,
      steps,
      traces,
    };
  }

  async registerEndpoint(input: ProviderRegistrationInput): Promise<DatasetEndpoint> {
    const created = await this.baseGateway.registerEndpoint(input);
    const enriched: DatasetEndpoint = {
      ...created,
      sampleParams: {
        query: "Custom lookup parameter",
        region: "LK / EU",
      },
    };
    this.endpoints.unshift(enriched);
    return enriched;
  }

  async getAllBondStatuses(): Promise<SlaBondStatus[]> {
    const statuses: SlaBondStatus[] = [];
    for (const ep of this.endpoints) {
      const status = await this.cardano.getSlaBondStatus(ep.endpointId);
      if (status) statuses.push(status);
    }
    return statuses;
  }

  async settleEndpointPayout(endpointId: string): Promise<{ settledLovelace: string; txHash: string }> {
    const before = await this.cardano.getSlaBondStatus(endpointId);
    const settledLovelace = before?.accruedRevenueLovelace ?? "0";
    await this.cardano.buildSettleSplitTx(endpointId);
    const after = await this.cardano.getSlaBondStatus(endpointId);
    return {
      settledLovelace,
      txHash: after?.lastTxHash ?? "",
    };
  }

  private findEndpoint(endpointId: string): DatasetEndpoint {
    const found = this.endpoints.find((ep) => ep.endpointId === endpointId);
    if (!found) throw new Error(`Unknown dataset endpoint: ${endpointId}`);
    return found;
  }
}

/**
 * Live HTTP client wired once `VITE_GATEWAY_MODE=live` points to Member 1's API Gateway.
 */
class LiveHttpVeilClient implements VeilWebClient {
  readonly mode = "live" as const;
  private activePresetId: BusinessPassPresetId = "licensed-sme";

  constructor(readonly baseUrl: string) {}

  getActivePassPreset(): BusinessPassPreset {
    return (
      BUSINESS_PASS_PRESETS.find((p) => p.id === this.activePresetId) ?? BUSINESS_PASS_PRESETS[0]!
    );
  }

  getActiveCredentialSummary() {
    const preset = this.getActivePassPreset();
    return {
      orgDisplayName: preset.label,
      tierLabel: preset.tierLabel,
      regionsLabel: preset.regionsLabel,
      revoked: false,
    };
  }

  async switchBusinessPass(presetId: BusinessPassPresetId): Promise<void> {
    this.activePresetId = presetId;
  }

  async listCatalog(): Promise<readonly DatasetEndpoint[]> {
    const res = await fetch(`${this.baseUrl}/api/catalog`);
    if (!res.ok) throw new Error(`Failed to fetch catalog (${res.status})`);
    return (await res.json()) as DatasetEndpoint[];
  }

  async requestChallenge(endpointId: string): Promise<Http402ChallengePayload> {
    const res = await fetch(`${this.baseUrl}/api/query/${encodeURIComponent(endpointId)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ params: {} }),
    });
    if (res.status !== 402) {
      throw new Error(`Expected HTTP 402 Payment Required, received ${res.status}`);
    }
    return (await res.json()) as Http402ChallengePayload;
  }

  async executeVerifiedQuery<TData = Record<string, unknown>>(
    request: QueryRequestPayload,
    options?: {
      payerAddress?: string;
      signTx?: (unsignedTxCbor: string) => Promise<string>;
    },
  ): Promise<QuerySuccessResponse<TData>> {
    const challenge = await this.requestChallenge(request.endpointId);

    const prepRes = await fetch(`${this.baseUrl}/api/x402/prepare`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpointId: request.endpointId,
        payerAddress: options?.payerAddress ?? DEMO_ADDRESSES.DEMO_BUYER_PREPROD,
        presetId: this.activePresetId,
        challenge,
      }),
    });
    if (!prepRes.ok) {
      let msg = `Failed to prepare x402 payment & ZK proof (${prepRes.status})`;
      try {
        const errJson = (await prepRes.json()) as { message?: string; error?: string };
        if (errJson.message) msg = errJson.message;
      } catch {
        // fallback to status message
      }
      throw new Error(msg);
    }
    const prepared = (await prepRes.json()) as {
      unsignedTxCbor: string;
      zkProofHex: string;
      nullifierHash: string;
      policyId: string;
      cardanoMode?: "mock" | "live";
    };

    const signedTxCbor =
      prepared.cardanoMode === "live" && options?.signTx
        ? await options.signTx(prepared.unsignedTxCbor)
        : prepared.unsignedTxCbor;

    const retryRes = await fetch(`${this.baseUrl}/api/query/${encodeURIComponent(request.endpointId)}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [HTTP_HEADERS.PAYMENT_SIGNATURE]: signedTxCbor,
        [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: prepared.zkProofHex,
        [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: prepared.nullifierHash,
        [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: prepared.policyId,
      },
      body: JSON.stringify({ params: request.params }),
    });

    if (!retryRes.ok) {
      let msg = `Verified query failed (${retryRes.status})`;
      try {
        const errJson = (await retryRes.json()) as { message?: string; error?: string };
        if (errJson.message) msg = errJson.message;
      } catch {
        // fallback
      }
      throw new Error(msg);
    }
    return (await retryRes.json()) as QuerySuccessResponse<TData>;
  }

  async runAgentResearch(request: AgentResearchRequest): Promise<AgentResearchResponse> {
    const res = await fetch(`${this.baseUrl}/api/agent/research`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error(`AI Agent request failed (${res.status})`);
    return (await res.json()) as AgentResearchResponse;
  }

  async registerEndpoint(input: ProviderRegistrationInput): Promise<DatasetEndpoint> {
    const res = await fetch(`${this.baseUrl}/api/provider/endpoints`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(`Endpoint registration failed (${res.status})`);
    return (await res.json()) as DatasetEndpoint;
  }

  async getAllBondStatuses(): Promise<SlaBondStatus[]> {
    const res = await fetch(`${this.baseUrl}/api/provider/bonds`);
    if (!res.ok) return [];
    return (await res.json()) as SlaBondStatus[];
  }

  async settleEndpointPayout(endpointId: string): Promise<{ settledLovelace: string; txHash: string }> {
    const res = await fetch(`${this.baseUrl}/api/provider/settle/${encodeURIComponent(endpointId)}`, {
      method: "POST",
    });
    if (!res.ok) throw new Error(`Settlement failed (${res.status})`);
    return (await res.json()) as { settledLovelace: string; txHash: string };
  }
}

let cachedClient: VeilWebClient | null = null;

export function getVeilClient(): VeilWebClient {
  if (cachedClient) return cachedClient;
  const config = readSwitchboardConfig({
    GATEWAY_MODE: import.meta.env.VITE_GATEWAY_MODE,
    NEXT_PUBLIC_GATEWAY_URL: import.meta.env.VITE_GATEWAY_URL,
  });

  cachedClient =
    config.gatewayMode === "live"
      ? new LiveHttpVeilClient(config.gatewayUrl)
      : new InteractiveMockVeilClient();
  return cachedClient;
}
