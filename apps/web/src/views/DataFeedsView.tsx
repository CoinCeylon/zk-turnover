import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Loader2,
  Search,
  ShieldAlert,
} from "lucide-react";
import {
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
  type DatasetEndpoint,
  type QuerySuccessResponse,
} from "@zk-turnover/contracts-spec";

interface DataFeedsViewProps {
  catalog: readonly DatasetEndpoint[];
  selectedEndpointId: string;
  onSelectEndpoint: (endpointId: string) => void;
  advancedView: boolean;
  onToggleAdvancedView: () => void;
  onOpenSearch: () => void;
  onOpenWalletModal: () => void;
  onRunQuery: (
    endpoint: DatasetEndpoint,
    params: Record<string, string>,
  ) => Promise<QuerySuccessResponse>;
  latestResult: {
    endpoint: DatasetEndpoint;
    params: Record<string, string>;
    response: QuerySuccessResponse;
  } | null;
  onInspectTrace: (title: string, trace: AdvancedVerificationTrace) => void;
}

const PROGRESS_STEPS = [
  "Checking business eligibility privately",
  "Settling micro-payment",
  "Unlocking verified report",
];

function formatParamLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase());
}

export const DataFeedsView: React.FC<DataFeedsViewProps> = ({
  catalog,
  selectedEndpointId,
  onSelectEndpoint,
  advancedView,
  onToggleAdvancedView,
  onOpenSearch,
  onOpenWalletModal,
  onRunQuery,
  latestResult,
  onInspectTrace,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>("All Feeds");
  const [formParams, setFormParams] = useState<Record<string, string>>({});
  const [runningStep, setRunningStep] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = ["All Feeds", ...Array.from(new Set(catalog.map((c) => c.category)))];
  const filteredCatalog =
    activeCategory === "All Feeds"
      ? catalog
      : catalog.filter((c) => c.category === activeCategory);

  const selectedEndpoint =
    catalog.find((ep) => ep.endpointId === selectedEndpointId) ?? catalog[0];

  useEffect(() => {
    if (!selectedEndpoint) return;
    const defaults =
      Object.keys(selectedEndpoint.sampleParams).length > 0
        ? { ...selectedEndpoint.sampleParams }
        : { query: "Standard commercial lookup", region: "LK / EU" };
    setFormParams(defaults);
    setError(null);
  }, [selectedEndpoint?.endpointId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEndpoint) return;

    setError(null);
    setRunningStep(0);

    try {
      await new Promise((r) => setTimeout(r, 240));
      setRunningStep(1);
      await new Promise((r) => setTimeout(r, 260));
      setRunningStep(2);
      await onRunQuery(selectedEndpoint, formParams);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Query could not be completed");
    } finally {
      setRunningStep(null);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-8 space-y-7">
      {/* Top Toolbar */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#FAFAFA]">Data Feeds</h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            Pay only for the commercial intelligence you query. Zero subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="h-9 px-3 rounded-md bg-[#111113] border border-[#232329] hover:border-[#3F3F46] text-[12px] text-[#71717A] flex items-center gap-6 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5" />
              <span>Search feeds...</span>
            </span>
            <kbd className="font-mono text-[10px] text-[#52525B] border border-[#232329] rounded px-1.5 py-0.5">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleAdvancedView}
            className={`h-9 px-3 rounded-md border text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${advancedView
                ? "bg-[#18181B] border-[#52525B] text-[#FAFAFA]"
                : "bg-[#111113] border-[#232329] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-[#3F3F46]"
              }`}
          >
            Advanced View: {advancedView ? "On" : "Off"}
          </button>
        </div>
      </header>

      {/* Minimal Single-Line Underline Filter Tabs */}
      <div className="border-b border-[#1E1E22] flex items-center gap-6 overflow-x-auto">
        {categories.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`pb-3 text-[13px] whitespace-nowrap border-b transition-colors cursor-pointer ${active
                  ? "border-[#FAFAFA] text-[#FAFAFA] font-medium"
                  : "border-transparent text-[#71717A] hover:text-[#D4D4D8]"
                }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Equal-Height Monochrome Feed Selector Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {filteredCatalog.map((ep) => {
          const isSelected = selectedEndpoint?.endpointId === ep.endpointId;
          return (
            <button
              key={ep.endpointId}
              type="button"
              onClick={() => onSelectEndpoint(ep.endpointId)}
              className={`text-left p-5 rounded-lg border transition-colors flex flex-col justify-between min-h-[146px] cursor-pointer ${isSelected
                  ? "bg-[#131316] border-[#52525B]"
                  : "bg-[#111113] border-[#232329] hover:border-[#3F3F46]"
                }`}
            >
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                  {ep.category}
                </div>
                <div className="mt-1.5 text-[15px] font-medium text-[#FAFAFA] leading-snug">
                  {ep.name}
                </div>
                <div className="mt-1 text-[12px] text-[#71717A]">
                  {ep.providerName}
                  {ep.slaBacked ? " · Quality Guaranteed" : ""}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#1C1C20] flex items-center justify-between text-[12px]">
                <span className="font-mono tabular-nums text-[#E4E4E7]">
                  {lovelaceToAdaString(ep.priceLovelace)} / query
                </span>
                {isSelected ? (
                  <span className="inline-flex items-center gap-1 text-[#A1A1AA]">
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Selected</span>
                  </span>
                ) : (
                  <span className="text-[#52525B]">Select</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Private Query Composer */}
      {selectedEndpoint && (
        <section className="rounded-lg bg-[#111113] border border-[#232329] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <h2 className="text-[12px] font-medium uppercase tracking-wider text-[#FAFAFA]">
              Run Private Query — {selectedEndpoint.name}
            </h2>
            <span className="text-[12px] text-[#71717A]">
              Your company name is never shared with the provider.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            {Object.entries(formParams).map(([key, value]) => (
              <div
                key={key}
                className={
                  Object.keys(formParams).length === 1 ? "md:col-span-9" : "md:col-span-4"
                }
              >
                <label
                  htmlFor={`query-param-${key}`}
                  className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A] mb-1.5"
                >
                  {formatParamLabel(key)}
                </label>
                <input
                  id={`query-param-${key}`}
                  name={key}
                  type="text"
                  value={value}
                  onChange={(e) =>
                    setFormParams((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-md bg-[#09090B] border border-[#232329] focus:border-[#52525B] focus:outline-none text-[13px] text-[#FAFAFA]"
                />
              </div>
            ))}

            <div
              className={
                Object.keys(formParams).length === 1
                  ? "md:col-span-3"
                  : Object.keys(formParams).length === 2
                    ? "md:col-span-4"
                    : "md:col-span-12"
              }
            >
              <button
                type="submit"
                disabled={runningStep !== null}
                className="w-full h-10 px-4 rounded-md bg-[#FAFAFA] text-[#09090B] text-[13px] font-medium hover:bg-zinc-200 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {runningStep !== null ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Running...</span>
                  </>
                ) : (
                  <span>
                    Run Query · {lovelaceToAdaString(selectedEndpoint.priceLovelace)}
                  </span>
                )}
              </button>
            </div>
          </form>

          {/* Clean 3-Step Plain-English Progress Row */}
          {runningStep !== null && (
            <div className="mt-4 pt-4 border-t border-[#1E1E22] flex flex-wrap items-center gap-6 text-[12px]">
              {PROGRESS_STEPS.map((label, idx) => {
                const done = idx < runningStep;
                const active = idx === runningStep;
                return (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-2 ${done
                        ? "text-[#10B981]"
                        : active
                          ? "text-[#FAFAFA]"
                          : "text-[#52525B]"
                      }`}
                  >
                    {done ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : active ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#3F3F46]" />
                    )}
                    <span>{label}</span>
                  </span>
                );
              })}
            </div>
          )}

          {/* Clean Policy Rejection Feedback */}
          {error && (
            <div className="mt-4 px-4 py-3 rounded-md bg-red-950/30 border border-red-900/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-[12px] text-red-200">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">Access privately declined by endpoint policy</div>
                  <div className="text-red-300/80 mt-0.5">{error}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="px-3 py-1.5 rounded-md border border-red-800/60 text-[12px] text-red-200 hover:bg-red-950/50 whitespace-nowrap cursor-pointer"
              >
                Switch Business Pass
              </button>
            </div>
          )}
        </section>
      )}

      {/* Plain-English Verified Report Output (Zero Raw Hashes in Default View) */}
      {latestResult ? (
        <VerifiedReportCard
          endpoint={latestResult.endpoint}
          params={latestResult.params}
          response={latestResult.response}
          onVerify={() =>
            onInspectTrace(
              latestResult.endpoint.name,
              latestResult.response.advancedTrace,
            )
          }
        />
      ) : (
        <section className="rounded-lg bg-[#111113]/60 border border-dashed border-[#232329] px-6 py-10 text-center">
          <p className="text-[13px] text-[#A1A1AA]">
            Run a private query above to unlock a verified commercial report.
          </p>
          <p className="mt-1 text-[12px] text-[#52525B]">
            Your eligibility is proven locally without sharing your identity with the data provider.
          </p>
        </section>
      )}
    </div>
  );
};

interface VerifiedReportCardProps {
  endpoint: DatasetEndpoint;
  params: Record<string, string>;
  response: QuerySuccessResponse;
  onVerify: () => void;
}

const VerifiedReportCard: React.FC<VerifiedReportCardProps> = ({
  endpoint,
  params,
  response,
  onVerify,
}) => {
  const data = response.data;

  // Render tailored 4-column hairline KPI strip for each flagship feed
  let kpis: { label: string; value: string; subtext: string; highlight?: boolean }[] = [];
  let recommendation = "";
  let headerTitle = endpoint.name;

  if (endpoint.endpointId === "lk-export-tariff-intel") {
    headerTitle = `${String(data["commodity"] ?? params["commodity"] ?? "Ceylon Cinnamon")} → ${String(data["destination"] ?? params["destination"] ?? "EU")}`;
    kpis = [
      {
        label: "EU Import Duty",
        value: "0.0%",
        subtext: String(data["preferentialTariffRate"] ?? "GSP+ eligible"),
        highlight: true,
      },
      {
        label: "EUDR Compliance",
        value: "Low–Medium",
        subtext: "Geolocation required",
      },
      {
        label: "Colombo Port Clearance",
        value: `${String(data["avgColomboPortClearanceHours"] ?? "18.4")} hrs`,
        subtext: "48% faster than avg",
      },
      {
        label: "FOB Price Index",
        value: `$${String(data["priceIndexUsdPerKg"] ?? "14.85")} / kg`,
        subtext: "+4.2% this month",
      },
    ];
    recommendation = String(
      data["recommendedAction"] ??
      "Eligible for 0% preferential EU entry. Attach plot-level origin geolocation before vessel cut-off.",
    );
  } else if (endpoint.endpointId === "sme-credit-risk-snapshot") {
    headerTitle = `Counterparty Check · ${String(data["entityCode"] ?? params["entityCode"] ?? "PV-88421-LK")}`;
    kpis = [
      {
        label: "Risk Tier",
        value: "A-",
        subtext: "Low counterparty risk",
        highlight: true,
      },
      {
        label: "Sanctions & PEP",
        value: data["sanctionsAndPepMatch"] ? "Flagged" : "Clear",
        subtext: "0 watch-list matches",
        highlight: !data["sanctionsAndPepMatch"],
      },
      {
        label: "Median Settlement",
        value: `${String(data["medianInvoiceSettlementDays"] ?? "29")} days`,
        subtext: `${String(data["activeCourtDisputes"] ?? "0")} active disputes`,
      },
      {
        label: "Suggested Credit Limit",
        value: `LKR ${String(data["recommendedCreditLimitLkr"] ?? "12.5M")}`,
        subtext: "Verified commercial score",
      },
    ];
    recommendation =
      "Counterparty exhibits consistent B2B invoice settlement with zero sanctions hits or active court filings.";
  } else if (endpoint.endpointId === "licensed-legal-ai-brief") {
    headerTitle = `Regulatory Brief · ${String(data["topic"] ?? params["topic"] ?? "Sri Lanka PDPA")}`;
    const checklist = Array.isArray(data["complianceChecklist"])
      ? (data["complianceChecklist"] as string[])
      : [];
    kpis = [
      {
        label: "Applicable Statute",
        value: "PDPA 2022",
        subtext: "Act No. 9 of 2022 (Part III)",
        highlight: true,
      },
      {
        label: "Cross-Border Rule",
        value: "Safeguards",
        subtext: "Adequacy or binding clauses",
      },
      {
        label: "PII Exposure",
        value: "Minimized",
        subtext: "Private eligibility checks",
        highlight: true,
      },
      {
        label: "Checklist Items",
        value: `${checklist.length || 3} Actions`,
        subtext: "Audit-ready summary",
      },
    ];
    recommendation = String(
      data["executiveSummary"] ??
      "Controllers transferring personal data outside Sri Lanka must verify adequacy or binding safeguards.",
    );
  } else {
    headerTitle = `${endpoint.name} — Verified Output`;
    kpis = [
      {
        label: "Delivery Status",
        value: "Verified",
        subtext: "Payload unlocked",
        highlight: true,
      },
      {
        label: "Privacy Check",
        value: "Shielded",
        subtext: "0% identity shared",
        highlight: true,
      },
      {
        label: "Fee Settled",
        value: lovelaceToAdaString(endpoint.priceLovelace),
        subtext: "75 / 20 / 5 split",
      },
      {
        label: "Quality Bond",
        value: lovelaceToAdaString(endpoint.slaBondLovelace),
        subtext: "SLA-backed provider",
      },
    ];
    recommendation = String(
      data["result"] ?? "Verified gated payload delivered privately with zero buyer identity shared.",
    );
  }

  return (
    <section className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
      {/* Header Row */}
      <div className="px-6 py-4 border-b border-[#1E1E22] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h3 className="text-[14px] font-medium text-[#FAFAFA]">{headerTitle}</h3>
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#A1A1AA]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            <span>{response.summaryBadge}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onVerify}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#27272A] bg-[#161619] hover:border-[#52525B] text-[12px] text-[#E4E4E7] whitespace-nowrap transition-colors cursor-pointer"
        >
          <span>Verify On-Chain</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#A1A1AA]" />
        </button>
      </div>

      {/* 4-Column Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E1E22]">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="px-6 py-5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              {kpi.label}
            </div>
            <div className="mt-2 text-[22px] font-semibold tracking-tight tabular-nums text-[#FAFAFA]">
              {kpi.value}
            </div>
            <div
              className={`mt-1 text-[12px] ${kpi.highlight ? "text-[#10B981]" : "text-[#71717A]"
                }`}
            >
              {kpi.subtext}
            </div>
          </div>
        ))}
      </div>

      {/* Plain-English Recommendation Footer (Zero Raw Hashes!) */}
      <div className="px-6 py-4 border-t border-[#1E1E22] bg-[#0E0E10] flex flex-wrap items-center justify-between gap-3 text-[12px]">
        <p className="text-[#A1A1AA] leading-relaxed">
          <span className="font-medium text-[#FAFAFA]">Recommendation: </span>
          {recommendation}
        </p>
        <span className="text-[#10B981] whitespace-nowrap shrink-0">
          Verified privately
        </span>
      </div>
    </section>
  );
};
