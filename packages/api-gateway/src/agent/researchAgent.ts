import {
  HTTP_HEADERS,
  MockCardanoAdapter,
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
  type AgentResearchRequest,
  type AgentResearchResponse,
  type AgentStepTrace,
  type CardanoAdapter,
  type DatasetEndpoint,
  type Http402ChallengePayload,
  type MidnightAdapter,
  type QuerySuccessResponse,
} from "@zk-turnover/contracts-spec";
import type { GatewayConfig } from "../config.js";
import type { SqliteGatewayStore } from "../store/gatewayStore.js";
import type { GatewayCredentialManager } from "./credentialManager.js";

export class BudgetCapExceededError extends Error {
  constructor(
    public readonly endpointId: string,
    public readonly requiredLovelace: string,
    public readonly budgetCapLovelace: string,
    message: string,
  ) {
    super(message);
  }
}

export type AgentSseEvent =
  | {
      type: "STEP_STARTED";
      step: number;
      endpointId: string;
      params: Record<string, string>;
      timestamp: number;
    }
  | {
      type: "HTTP_402_CHALLENGE";
      endpointId: string;
      amountLovelace: string;
      policyId: string;
      timestamp: number;
    }
  | {
      type: "ZK_PROOF_READY";
      endpointId: string;
      nullifierHash: string;
      identityExposed: false;
      timestamp: number;
    }
  | {
      type: "CARDANO_SETTLED";
      endpointId: string;
      txHash: string;
      explorerUrl: string;
      lovelace: string;
      timestamp: number;
    }
  | {
      type: "BUDGET_EXCEEDED";
      endpointId: string;
      message: string;
      timestamp: number;
    }
  | {
      type: "FINAL_ANSWER";
      response: AgentResearchResponse;
      timestamp: number;
    };

interface PlannedStep {
  endpointId: string;
  params: Record<string, string>;
}

export interface ResearchAgentDeps {
  config: GatewayConfig;
  midnight: MidnightAdapter;
  cardano: CardanoAdapter;
  store: SqliteGatewayStore;
  credentials: GatewayCredentialManager;
  getBaseUrl: () => string;
}

function detectDestination(questionLower: string): string {
  if (/\buk\b|britain|london|dcts/.test(questionLower)) return "UK";
  if (/\busa?\b|united states|america/.test(questionLower)) return "US";
  if (/\buae\b|dubai|gcc/.test(questionLower)) return "UAE";
  return "EU";
}

function detectCompanyQuery(question: string): string | undefined {
  const lower = question.toLowerCase();
  if (lower.includes("serendib")) return "Serendib Spices Ltd";
  if (lower.includes("pv-88421-lk")) return "PV-88421-LK";
  const match = question.match(
    /(?:for|check|supplier|company|counterparty)\s+([A-Z0-9][A-Za-z0-9\- ]{2,40}?(?:Ltd|Pvt|PLC|LK))/,
  );
  if (match?.[1]) return match[1].trim();
  if (/risk|supplier|sme|sanction|counterparty|credit/i.test(question)) {
    return "PV-88421-LK";
  }
  return undefined;
}

function planQueries(question: string, catalog: readonly DatasetEndpoint[]): PlannedStep[] {
  const lower = question.toLowerCase();
  const destination = detectDestination(lower);
  const steps: PlannedStep[] = [];
  const hasEndpoint = (id: string) => catalog.some((ep) => ep.endpointId === id);

  const commodities: string[] = [];
  if (lower.includes("cinnamon")) commodities.push("Ceylon Cinnamon (HS 0906.11)");
  if (lower.includes("tea")) commodities.push("Pure Ceylon Black Tea (HS 0902.40)");
  if (lower.includes("apparel") || lower.includes("garment") || lower.includes("textile")) {
    commodities.push("Sri Lankan Apparel (HS 6109.10)");
  }
  if (lower.includes("coconut")) commodities.push("Organic Virgin Coconut Oil (HS 1513.19)");

  if (hasEndpoint("lk-export-tariff-intel")) {
    if (commodities.length > 0) {
      for (const commodity of commodities) {
        steps.push({
          endpointId: "lk-export-tariff-intel",
          params: { commodity, destination },
        });
      }
    } else if (/tariff|eu|eudr|export|port|customs|gsp/i.test(lower)) {
      steps.push({
        endpointId: "lk-export-tariff-intel",
        params: { commodity: "Ceylon Cinnamon (HS 0906.11)", destination },
      });
    }
  }

  const company = detectCompanyQuery(question);
  if (company && hasEndpoint("sme-credit-risk-snapshot")) {
    steps.push({
      endpointId: "sme-credit-risk-snapshot",
      params: { entityCode: company, jurisdiction: "LK" },
    });
  }

  if (
    hasEndpoint("licensed-legal-ai-brief") &&
    (/pdpa|legal|privacy|law|compliance|act|eudr|regulation/i.test(lower) || steps.length < 2)
  ) {
    steps.push({
      endpointId: "licensed-legal-ai-brief",
      params: { topic: question.slice(0, 140) },
    });
  }

  if (steps.length === 1 && hasEndpoint("lk-export-tariff-intel") && steps[0]?.endpointId !== "lk-export-tariff-intel") {
    steps.unshift({
      endpointId: "lk-export-tariff-intel",
      params: { commodity: "Ceylon Cinnamon (HS 0906.11)", destination },
    });
  }

  if (steps.length === 0 && catalog[0]) {
    steps.push({
      endpointId: catalog[0].endpointId,
      params: { topic: question },
    });
  }

  return steps;
}

async function synthesizeWithOptionalLlm(
  apiKey: string,
  question: string,
  collected: Array<{ endpointId: string; data: Record<string, unknown> }>,
): Promise<string | null> {
  if (!apiKey) return null;

  const prompt = [
    `You are the Veil402 Autonomous Research Assistant. Synthesize a crisp markdown executive briefing answering the user's question using ONLY the verified paid datasets below.`,
    `User question: ${question}`,
    `Verified dataset payloads: ${JSON.stringify(collected)}`,
  ].join("\n\n");

  try {
    if (apiKey.startsWith("AIza")) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
          signal: AbortSignal.timeout(12_000),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    } else if (apiKey.startsWith("sk-")) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    }
  } catch {
  }

  return null;
}

function formatDeterministicMarkdown(
  question: string,
  collected: Array<{ endpointId: string; data: Record<string, unknown> }>,
  traces: AdvancedVerificationTrace[],
  totalSpent: bigint,
  partialBudgetNote?: string,
): string {
  const lines: string[] = [
    `### Autonomous Research Summary`,
    `Query: **${question}**`,
    ``,
  ];

  for (const item of collected) {
    const d = item.data;
    if (item.endpointId === "lk-export-tariff-intel") {
      lines.push(
        `- **Trade & Tariff (${String(d["commodity"] ?? "Export Commodity")} → ${String(d["destination"] ?? "EU")}):** ${String(d["preferentialTariffRate"] ?? "0.0% GSP+")} · Risk: ${String(d["eudrComplianceRisk"] ?? "Moderate")} · Avg Colombo Clearance: ${String(d["avgColomboPortClearanceHours"] ?? 18.4)} hrs. *Action:* ${String(d["recommendedAction"] ?? "")}`,
      );
    } else if (item.endpointId === "sme-credit-risk-snapshot") {
      lines.push(
        `- **Counterparty Risk (${String(d["legalName"] ?? d["entityCode"] ?? "SME")}):** Rating **${String(d["riskTier"] ?? "A-")}** · Sanctions/PEP Match: **${String(d["sanctionsAndPepMatch"] ?? false)}** · Recommended Credit Limit: LKR ${String(d["recommendedCreditLimitLkr"] ?? "12,500,000")}.`,
      );
    } else {
      lines.push(
        `- **Regulatory Brief (${String(d["applicableStatute"] ?? "Sri Lanka PDPA")}):** ${String(d["executiveSummary"] ?? "")}`,
      );
    }
  }

  if (partialBudgetNote) {
    lines.push(``, `> **Budget Guardrail:** ${partialBudgetNote}`);
  }

  lines.push(
    ``,
    `- **Zero-Knowledge Privacy & Settlement Proof:** Executed **${traces.length}** verified pay-per-call HTTP \`402\` queries totaling **${lovelaceToAdaString(totalSpent)}** with zero corporate identity exposed and unlinkable Midnight nullifiers.`,
  );

  return lines.join("\n");
}

export class AutonomousResearchAgent {
  constructor(private readonly deps: ResearchAgentDeps) {}

  async runResearch(
    request: AgentResearchRequest,
    onEvent?: (event: AgentSseEvent) => void,
  ): Promise<AgentResearchResponse> {
    const emit = (ev: AgentSseEvent) => onEvent?.(ev);
    const catalog = this.deps.store.listEndpoints();
    const plan = planQueries(request.question, catalog);
    const budgetCap = BigInt(request.maxBudgetLovelace ?? "10000000");

    const steps: AgentStepTrace[] = [];
    const traces: AdvancedVerificationTrace[] = [];
    const collectedData: Array<{ endpointId: string; data: Record<string, unknown> }> = [];
    let totalSpent = 0n;
    let stepNum = 1;
    let partialBudgetNote: string | undefined;

    for (const planned of plan) {
      const endpointUrl = `${this.deps.getBaseUrl()}/api/query/${encodeURIComponent(planned.endpointId)}`;
      emit({
        type: "STEP_STARTED",
        step: stepNum,
        endpointId: planned.endpointId,
        params: planned.params,
        timestamp: Date.now(),
      });

      const firstRes = await fetch(endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ params: planned.params }),
      });

      if (firstRes.status !== 402) {
        throw new Error(
          `Expected HTTP 402 challenge from ${endpointUrl}, received ${firstRes.status}`,
        );
      }

      const challenge = (await firstRes.json()) as Http402ChallengePayload;
      const price = BigInt(challenge.payment.amountLovelace);

      emit({
        type: "HTTP_402_CHALLENGE",
        endpointId: planned.endpointId,
        amountLovelace: challenge.payment.amountLovelace,
        policyId: challenge.privacy.policy.policyId,
        timestamp: Date.now(),
      });

      const nextSpend = totalSpent + price;
      if (nextSpend > budgetCap) {
        const msg = `Session budget cap (${lovelaceToAdaString(budgetCap)}) would be exceeded by ${planned.endpointId} (${lovelaceToAdaString(price)}). Increase your cap to continue.`;
        emit({
          type: "BUDGET_EXCEEDED",
          endpointId: planned.endpointId,
          message: msg,
          timestamp: Date.now(),
        });
        if (traces.length === 0) {
          throw new BudgetCapExceededError(
            planned.endpointId,
            challenge.payment.amountLovelace,
            budgetCap.toString(),
            msg,
          );
        }
        partialBudgetNote = msg;
        break;
      }

      const zkProof = await this.deps.credentials.generateProofForEndpoint({
        midnight: this.deps.midnight,
        endpointId: planned.endpointId,
        policy: challenge.privacy.policy,
        epoch: challenge.privacy.currentEpoch,
      });

      emit({
        type: "ZK_PROOF_READY",
        endpointId: planned.endpointId,
        nullifierHash: zkProof.nullifierHash,
        identityExposed: false,
        timestamp: Date.now(),
      });

      const unsignedTx = await this.deps.cardano.buildX402PaymentTx({
        endpointId: planned.endpointId,
        toScriptAddress: challenge.payment.payToAddress,
        amountLovelace: challenge.payment.amountLovelace,
        payerAddress: "addr_test1qzveil402aiagentpreprod000000000000000000000000000001",
        nullifierHash: zkProof.nullifierHash,
        policyId: challenge.privacy.policy.policyId,
        splitBps: challenge.payment.splitBps,
      });

      const signedTxCbor =
        this.deps.cardano.mode === "mock"
          ? MockCardanoAdapter.mockSignTx(
              unsignedTx.unsignedTxCbor,
              "addr_test1qzveil402aiagentpreprod000000000000000000000000000001",
            )
          : unsignedTx.unsignedTxCbor;

      const retryRes = await fetch(endpointUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [HTTP_HEADERS.PAYMENT_SIGNATURE]: signedTxCbor,
          [HTTP_HEADERS.MIDNIGHT_ZK_PROOF]: zkProof.proofHex,
          [HTTP_HEADERS.MIDNIGHT_NULLIFIER]: zkProof.nullifierHash,
          [HTTP_HEADERS.MIDNIGHT_POLICY_ID]: zkProof.policyId,
        },
        body: JSON.stringify({ params: planned.params }),
      });

      if (!retryRes.ok) {
        const errBody = await retryRes.text();
        throw new Error(`Gateway rejected agent query (${retryRes.status}): ${errBody}`);
      }

      const querySuccess = (await retryRes.json()) as QuerySuccessResponse;
      totalSpent = nextSpend;
      traces.push(querySuccess.advancedTrace);
      collectedData.push({
        endpointId: planned.endpointId,
        data: querySuccess.data,
      });

      const txHash = querySuccess.advancedTrace.cardanoSettlement.txHash;
      const explorerUrl = querySuccess.advancedTrace.cardanoSettlement.explorerUrl;
      const nullifierHash = querySuccess.advancedTrace.midnightProof.nullifierHash;

      emit({
        type: "CARDANO_SETTLED",
        endpointId: planned.endpointId,
        txHash,
        explorerUrl,
        lovelace: challenge.payment.amountLovelace,
        timestamp: Date.now(),
      });

      const endpointMeta = this.deps.store.getEndpoint(planned.endpointId);
      steps.push({
        step: stepNum++,
        title: endpointMeta?.name ?? planned.endpointId,
        detail: querySuccess.summaryBadge,
        status: "done",
        endpointId: planned.endpointId,
        txHash,
        explorerUrl,
        nullifierHash,
      });
    }

    const llmMarkdown = await synthesizeWithOptionalLlm(
      this.deps.config.aiAgentApiKey,
      request.question,
      collectedData,
    );

    const answerMarkdown =
      llmMarkdown ??
      formatDeterministicMarkdown(
        request.question,
        collectedData,
        traces,
        totalSpent,
        partialBudgetNote,
      );

    const finalResponse: AgentResearchResponse = {
      question: request.question,
      answerMarkdown,
      totalSpentLovelace: totalSpent.toString(),
      queriesExecuted: traces.length,
      steps,
      traces,
    };

    emit({
      type: "FINAL_ANSWER",
      response: finalResponse,
      timestamp: Date.now(),
    });

    return finalResponse;
  }
}
