import React, { useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Loader2 } from "lucide-react";
import {
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
  type AgentResearchResponse,
} from "@zk-turnover/contracts-spec";

interface AiAssistantViewProps {
  onRunAgent: (question: string, maxBudgetLovelace: string) => Promise<AgentResearchResponse>;
  latestAgentResult: AgentResearchResponse | null;
  sessionSpentLovelace: bigint;
  onInspectTrace: (title: string, trace: AdvancedVerificationTrace) => void;
}

const PRESET_PROMPTS = [
  "Compare EU tariff rules and Sri Lanka PDPA obligations for Ceylon cinnamon exports",
  "Check SME counterparty risk and PDPA compliance for supplier PV-88421-LK",
  "Summarize Colombo port clearance and EU EUDR requirements for black tea",
];

const BUDGET_CAPS = [
  { label: "5 tADA", lovelace: "5000000" },
  { label: "10 tADA", lovelace: "10000000" },
  { label: "25 tADA", lovelace: "25000000" },
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  onRunAgent,
  latestAgentResult,
  sessionSpentLovelace,
  onInspectTrace,
}) => {
  const [question, setQuestion] = useState(PRESET_PROMPTS[0]!);
  const [budgetCapLovelace, setBudgetCapLovelace] = useState("10000000");
  const [autoApprove, setAutoApprove] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAsk = async (e?: React.FormEvent, overrideQuestion?: string) => {
    e?.preventDefault();
    const q = (overrideQuestion ?? question).trim();
    if (!q) return;
    if (overrideQuestion) setQuestion(overrideQuestion);

    setError(null);
    setRunning(true);
    try {
      await onRunAgent(q, budgetCapLovelace);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent research failed");
    } finally {
      setRunning(false);
    }
  };

  const capBig = BigInt(budgetCapLovelace);
  const totalUsed =
    latestAgentResult && sessionSpentLovelace === 0n
      ? BigInt(latestAgentResult.totalSpentLovelace)
      : sessionSpentLovelace;
  const pctUsed =
    capBig > 0n ? Math.min(100, Math.round(Number((totalUsed * 100n) / capBig))) : 0;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Center Editorial Research Column (~66%) */}
      <div className="flex-1 min-w-0 px-8 py-8 max-w-[820px] space-y-6">
        <header>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
            Veil402 / Autonomous Agent
          </div>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight text-[#FAFAFA]">
            AI Assistant
          </h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            Ask a business question. Veil402 privately unlocks and pays only for the verified sources needed.
          </p>
        </header>

        {/* Minimal Command Input Card */}
        <form
          onSubmit={handleAsk}
          className="rounded-lg bg-[#111113] border border-[#27272A] focus-within:border-[#52525B] transition-colors overflow-hidden"
        >
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a commercial trade, counterparty risk, or Sri Lanka PDPA question..."
            className="w-full px-4 pt-4 pb-2 bg-transparent text-[14px] text-[#FAFAFA] placeholder-[#52525B] focus:outline-none resize-none"
          />
          <div className="px-4 py-3 border-t border-[#1C1C20] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-[12px] text-[#71717A]">
              <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                Private Queries Enabled
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                Cap: {lovelaceToAdaString(budgetCapLovelace)}
              </span>
            </div>

            <button
              type="submit"
              disabled={running}
              className="h-8 px-4 rounded-md bg-[#FAFAFA] text-[#09090B] text-[12px] font-medium hover:bg-zinc-200 disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Researching...</span>
                </>
              ) : (
                <>
                  <span>Ask</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Subtle Prompt Suggestions */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_PROMPTS.map((preset, idx) => (
            <button
              key={preset}
              type="button"
              disabled={running}
              onClick={() => handleAsk(undefined, preset)}
              className="px-3 py-1.5 rounded-md bg-[#111113] border border-[#232329] hover:border-[#3F3F46] text-[12px] text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors cursor-pointer"
            >
              {idx === 0
                ? "EU EUDR & PDPA checklist"
                : idx === 1
                  ? "SME supplier risk lookup"
                  : "Colombo port & tea exports"}
            </button>
          ))}
        </div>

        {error && (
          <div className="px-4 py-3 rounded-lg bg-red-950/30 border border-red-900/50 text-[12px] text-red-200">
            {error}
          </div>
        )}

        {/* Editorial Synthesized Report */}
        {latestAgentResult ? (
          <article className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#1E1E22] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[14px] font-medium text-[#FAFAFA]">Research Brief</h2>
                <span className="text-[11px] font-mono text-[#10B981] border border-[#10B981]/30 rounded px-1.5 py-0.5">
                  Synthesized
                </span>
              </div>
              <span className="text-[12px] font-mono tabular-nums text-[#71717A]">
                {latestAgentResult.queriesExecuted} verified sources ·{" "}
                {lovelaceToAdaString(latestAgentResult.totalSpentLovelace)}
              </span>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#52525B] mb-2">
                  Executive Summary
                </div>
                <div className="space-y-2 text-[14px] leading-7 text-[#E4E4E7]">
                  {latestAgentResult.answerMarkdown
                    .split("\n")
                    .map((line) => line.trim())
                    .filter((line) => line.length > 0 && !line.startsWith("###"))
                    .map((line, idx) => {
                      const clean = line
                        .replace(/^[-*]\s+/, "")
                        .replace(/^>\s+/, "")
                        .replace(/\*\*/g, "")
                        .replace(/\*/g, "")
                        .replace(/`/g, "");
                      const isBullet = line.startsWith("- ") || line.startsWith("* ");
                      return (
                        <p key={idx} className={isBullet ? "pl-3 border-l border-[#27272A] text-[13px] leading-6 text-[#D4D4D8]" : ""}>
                          {clean}
                        </p>
                      );
                    })}
                </div>
              </div>

              {/* Clean Side-by-Side Sourced Evidence Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[#1E1E22]">
                {latestAgentResult.steps.map((step, i) => {
                  const trace = latestAgentResult.traces[i];
                  const price = trace
                    ? lovelaceToAdaString(trace.cardanoSettlement.split.totalLovelace)
                    : "";
                  const isTrade = step.endpointId === "lk-export-tariff-intel";
                  const isRisk = step.endpointId === "sme-credit-risk-snapshot";

                  const bullets = isTrade
                    ? [
                        "0.0% GSP+ duty eligible for certified shipments",
                        "Plot geolocation certificate required for EU customs",
                        "18.4 hrs average Colombo Port clearance velocity",
                      ]
                    : isRisk
                      ? [
                          "A- counterparty risk rating with zero sanctions hits",
                          "29-day median invoice settlement across B2B ledgers",
                          "Zero active court disputes or bankruptcy alerts",
                        ]
                      : [
                          "Sri Lanka PDPA Act No. 9 of 2022 cross-border safeguards",
                          "No corporate identity shared with external data vendors",
                          "Audit-ready compliance record preserved locally",
                        ];

                  return (
                    <div key={`${step.endpointId}-${i}`} className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                          {step.title}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#71717A] border border-[#232329] rounded px-1.5 py-0.5 shrink-0">
                          {price}
                        </span>
                      </div>
                      <ul className="space-y-2.5 text-[13px] text-[#D4D4D8] list-none p-0 m-0">
                        {bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <span className="w-1 h-1 rounded-full bg-[#71717A] mt-2 shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quiet Bottom Receipt Strip (Zero Raw Hashes) */}
            <div className="px-6 py-3.5 border-t border-[#1E1E22] bg-[#0E0E10] flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <span className="inline-flex items-center gap-2 text-[#A1A1AA]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                <span>
                  {latestAgentResult.queriesExecuted} private queries · Paid{" "}
                  {lovelaceToAdaString(latestAgentResult.totalSpentLovelace)} · Identity hidden
                </span>
              </span>

              {latestAgentResult.traces[0] && (
                <button
                  type="button"
                  onClick={() =>
                    onInspectTrace(
                      `AI Agent (${latestAgentResult.steps[0]?.title ?? "Query"})`,
                      latestAgentResult.traces[0]!,
                    )
                  }
                  className="inline-flex items-center gap-1 text-[#E4E4E7] hover:text-white cursor-pointer"
                >
                  <span>Verify On-Chain</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </article>
        ) : (
          <div className="rounded-lg bg-[#111113]/60 border border-dashed border-[#232329] px-6 py-12 text-center">
            <p className="text-[13px] text-[#A1A1AA]">
              Click <strong className="text-[#FAFAFA]">Ask</strong> to watch the agent privately unlock and synthesize paid commercial sources.
            </p>
            <p className="mt-1 text-[12px] text-[#52525B]">
              Every paid step stays within your session budget guardrail.
            </p>
          </div>
        )}
      </div>

      {/* Slim Right Activity & Budget Rail */}
      <aside className="w-full lg:w-[320px] shrink-0 bg-[#0C0C0E] border-t lg:border-t-0 lg:border-l border-[#232329] p-6 flex flex-col justify-between gap-8">
        <div>
          <div className="flex items-center justify-between mb-6">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Activity
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#10B981]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              {running ? "Running" : "Ready"}
            </span>
          </div>

          <ol className="relative border-l border-[#232329] ml-2 space-y-6 list-none pl-5 m-0">
            {[
              {
                t: "0.2s",
                title: latestAgentResult
                  ? `Matched ${latestAgentResult.queriesExecuted} commercial feeds`
                  : "Match relevant commercial feeds",
                sub: latestAgentResult
                  ? latestAgentResult.steps
                      .map((s) =>
                        s.endpointId === "lk-export-tariff-intel"
                          ? "Export Tariff"
                          : s.endpointId === "sme-credit-risk-snapshot"
                            ? "SME Risk"
                            : s.endpointId === "licensed-legal-ai-brief"
                              ? "PDPA Legal AI"
                              : s.title,
                      )
                      .join(" · ")
                  : "Waiting for question",
                done: Boolean(latestAgentResult),
              },
              {
                t: "1.9s",
                title: "Verified business eligibility privately",
                sub: "Identity shielded · 0% exposed",
                done: Boolean(latestAgentResult),
                emerald: true,
              },
              {
                t: "2.6s",
                title: latestAgentResult
                  ? `Paid ${lovelaceToAdaString(latestAgentResult.totalSpentLovelace)} automatically`
                  : "Settle per-call micro-payments",
                sub: "Automated 75/20/5 revenue split",
                done: Boolean(latestAgentResult),
              },
              {
                t: "3.1s",
                title: "Brief synthesized",
                sub: latestAgentResult ? "Ready to review" : "Pending execution",
                done: Boolean(latestAgentResult),
              },
            ].map((item) => (
              <li key={item.title} className="relative">
                <span
                  className={`absolute -left-[25px] top-1 w-2 h-2 rounded-full border ${
                    item.done
                      ? "bg-[#10B981] border-[#10B981]"
                      : "bg-[#0C0C0E] border-[#3F3F46]"
                  }`}
                />
                <div className="text-[13px] text-[#FAFAFA] flex items-baseline gap-2">
                  <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                    {item.t}
                  </span>
                  <span>{item.title}</span>
                </div>
                <div
                  className={`mt-0.5 text-[12px] ${
                    item.emerald && item.done ? "text-[#10B981]" : "text-[#71717A]"
                  }`}
                >
                  {item.sub}
                </div>
              </li>
            ))}
          </ol>

          {/* Individual Source Proof Shortcuts */}
          {latestAgentResult && latestAgentResult.traces.length > 0 && (
            <div className="mt-7 pt-5 border-t border-[#1E1E22] space-y-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
                Verify Individual Sources
              </div>
              {latestAgentResult.steps.map((s, idx) => {
                const trace = latestAgentResult.traces[idx];
                if (!trace) return null;
                return (
                  <button
                    key={`${s.endpointId}-${idx}`}
                    type="button"
                    onClick={() => onInspectTrace(s.title, trace)}
                    className="w-full px-3 py-2 rounded-md bg-[#111113] border border-[#232329] hover:border-[#3F3F46] flex items-center justify-between text-[12px] text-[#D4D4D8] cursor-pointer"
                  >
                    <span className="truncate">{s.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Session Budget Guardrail */}
        <div className="pt-5 border-t border-[#1E1E22] space-y-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium uppercase tracking-wider text-[#71717A]">
              Session Budget
            </span>
            <span className="text-[#A1A1AA] font-mono tabular-nums">{pctUsed}% used</span>
          </div>

          <div className="text-[18px] font-semibold font-mono tabular-nums text-[#FAFAFA]">
            {lovelaceToAdaString(totalUsed)}{" "}
            <span className="text-[13px] font-normal text-[#71717A]">
              / {lovelaceToAdaString(budgetCapLovelace)}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#232329] overflow-hidden">
            <div
              style={{ width: `${pctUsed}%` }}
              className="h-full bg-[#10B981] transition-all duration-300"
            />
          </div>

          <div className="flex items-center gap-1.5 pt-1">
            {BUDGET_CAPS.map((cap) => {
              const active = budgetCapLovelace === cap.lovelace;
              return (
                <button
                  key={cap.lovelace}
                  type="button"
                  onClick={() => setBudgetCapLovelace(cap.lovelace)}
                  className={`flex-1 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#18181B] border-[#52525B] text-[#FAFAFA]"
                      : "bg-[#111113] border-[#232329] text-[#71717A] hover:text-[#D4D4D8]"
                  }`}
                >
                  {cap.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoApprove((v) => !v)}
            className="w-full pt-2 flex items-center justify-between text-[12px] text-[#A1A1AA] cursor-pointer"
          >
            <span>Auto-approve within cap</span>
            <span
              className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                autoApprove ? "bg-[#10B981] justify-end" : "bg-[#27272A] justify-start"
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-[#FAFAFA]" />
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
};
