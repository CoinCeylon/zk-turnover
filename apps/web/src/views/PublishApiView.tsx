import React, { useState } from "react";
import { ArrowRight, Check, Copy, Loader2 } from "lucide-react";
import {
  DEFAULT_REVENUE_SPLIT_BPS,
  DEMO_ADDRESSES,
  JURISDICTION_FLAGS,
  LICENSE_TIERS,
  lovelaceToAdaString,
  type DatasetEndpoint,
  type ProviderRegistrationInput,
  type SlaBondStatus,
} from "@zk-turnover/contracts-spec";

interface PublishApiViewProps {
  catalog: readonly DatasetEndpoint[];
  bondStatuses: readonly SlaBondStatus[];
  sessionQueryCount: number;
  onPublishEndpoint: (input: ProviderRegistrationInput) => Promise<DatasetEndpoint>;
  onSettlePayout: (endpointId: string) => Promise<{ settledLovelace: string; txHash: string }>;
  onOpenFeedInPortal: (endpointId: string) => void;
}

const REGION_OPTIONS = [
  { code: "LK", flag: JURISDICTION_FLAGS.LK },
  { code: "EU", flag: JURISDICTION_FLAGS.EU },
  { code: "UK", flag: JURISDICTION_FLAGS.UK },
  { code: "US", flag: JURISDICTION_FLAGS.US },
  { code: "SG", flag: JURISDICTION_FLAGS.SG },
] as const;

const TIER_OPTIONS = [
  { label: "Public", tier: LICENSE_TIERS.PUBLIC },
  { label: "Licensed Business", tier: LICENSE_TIERS.LICENSED_SME },
  { label: "Enterprise", tier: LICENSE_TIERS.ENTERPRISE_REGULATED },
] as const;

const MIDDLEWARE_SNIPPET = `import { veil402 } from '@zk-turnover/sdk'
app.use('/api/tariff', veil402({
  price: '2.0 tADA', policy: 'tier2-lk-eu'
}))`;

export const PublishApiView: React.FC<PublishApiViewProps> = ({
  catalog,
  bondStatuses,
  sessionQueryCount,
  onPublishEndpoint,
  onSettlePayout,
  onOpenFeedInPortal,
}) => {
  const [name, setName] = useState("Sri Lanka Freight & Customs Index");
  const [category, setCategory] = useState("Trade & Supply Chain");
  const [priceAda, setPriceAda] = useState("2.0");
  const [minTier, setMinTier] = useState<number>(LICENSE_TIERS.LICENSED_SME);
  const [regionMask, setRegionMask] = useState<number>(
    JURISDICTION_FLAGS.LK | JURISDICTION_FLAGS.EU | JURISDICTION_FLAGS.UK,
  );
  const [dailyLimit, setDailyLimit] = useState("25");
  const [bondAda, setBondAda] = useState("50");

  const [submitting, setSubmitting] = useState(false);
  const [publishedFeed, setPublishedFeed] = useState<DatasetEndpoint | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleNotice, setSettleNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleRegion = (flag: number) => {
    setRegionMask((prev) => {
      const next = prev ^ flag;
      return next === 0 ? prev : next;
    });
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPublishedFeed(null);

    const parsedPrice = Number.parseFloat(priceAda);
    const parsedBond = Number.parseFloat(bondAda);
    const parsedLimit = Number.parseInt(dailyLimit, 10);

    if (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Enter a valid feed name and positive tADA price.");
      return;
    }
    if (!Number.isFinite(parsedBond) || parsedBond <= 0) {
      setError("Quality bond collateral must be greater than 0 tADA.");
      return;
    }

    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28)}-${Date.now().toString().slice(-4)}`;

    setSubmitting(true);
    try {
      const created = await onPublishEndpoint({
        endpointId: slug,
        name: name.trim(),
        category,
        description: `Privately gated commercial API endpoint (${parsedPrice} tADA per verified query).`,
        providerName: "Your Organization",
        priceLovelace: Math.round(parsedPrice * 1_000_000).toString(),
        policy: {
          minTier,
          allowedJurisdictionMask: regionMask,
          maxCallsPerEpoch: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 25,
        },
        ownerAddress: DEMO_ADDRESSES.DATASET_OWNER_PREPROD,
        operatorAddress: DEMO_ADDRESSES.API_OPERATOR_PREPROD,
        splitBps: DEFAULT_REVENUE_SPLIT_BPS,
        slaBondLovelace: Math.round(parsedBond * 1_000_000).toString(),
      });
      setPublishedFeed(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish endpoint");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettleAll = async () => {
    setSettleNotice(null);
    const payable = bondStatuses.filter((b) => BigInt(b.accruedRevenueLovelace) > 0n);
    if (payable.length === 0) {
      setSettleNotice("Run a query in Data Feeds or AI Assistant first to accrue settleable revenue.");
      return;
    }
    setSettlingId("all");
    try {
      let total = 0n;
      for (const b of payable) {
        const res = await onSettlePayout(b.endpointId);
        total += BigInt(res.settledLovelace);
      }
      setSettleNotice(
        `Settled ${lovelaceToAdaString(total)} via automated 75% / 20% / 5% revenue split.`,
      );
    } finally {
      setSettlingId(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(MIDDLEWARE_SNIPPET);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const totalAccrued = bondStatuses.reduce(
    (sum, b) => sum + BigInt(b.accruedRevenueLovelace),
    0n,
  );
  const totalBonded = bondStatuses.reduce((sum, b) => sum + BigInt(b.bondedLovelace), 0n);

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-8 space-y-7">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#FAFAFA]">Publish API</h1>
          <p className="mt-1 text-[13px] text-[#71717A]">
            Monetize any REST API per query with private access rules and automatic revenue splits.
          </p>
        </div>
      </header>

      {/* Top 4-Column Monochrome Stat Strip */}
      <section className="rounded-lg bg-[#111113] border border-[#232329] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E1E22]">
        <div className="px-6 py-5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Queries Served
          </div>
          <div className="mt-2 text-[24px] font-semibold tabular-nums text-[#FAFAFA]">
            {(1284 + sessionQueryCount).toLocaleString()}
          </div>
          <div className="mt-1 text-[12px] text-[#71717A]">+18.4% this month</div>
        </div>
        <div className="px-6 py-5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Ready to Settle
          </div>
          <div className="mt-2 text-[24px] font-semibold tabular-nums text-[#FAFAFA]">
            {lovelaceToAdaString(totalAccrued)}
          </div>
          <div className="mt-1 text-[12px] text-[#71717A]">Automated 75/20/5 split</div>
        </div>
        <div className="px-6 py-5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Quality Bond Locked
          </div>
          <div className="mt-2 text-[24px] font-semibold tabular-nums text-[#FAFAFA]">
            {lovelaceToAdaString(totalBonded)}
          </div>
          <div className="mt-1 text-[12px] text-[#10B981] inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Active across {bondStatuses.length} feeds
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Buyer Identity Leaks
          </div>
          <div className="mt-2 text-[24px] font-semibold tabular-nums text-[#FAFAFA]">0</div>
          <div className="mt-1 text-[12px] text-[#71717A]">100% private queries</div>
        </div>
      </section>

      {/* Two-Column Lower Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: New Commercial Data Feed Form */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-7 rounded-lg bg-[#111113] border border-[#232329] p-6 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-medium text-[#FAFAFA]">New Commercial Data Feed</h2>
            <span className="text-[11px] font-mono text-[#71717A]">Pay-per-query metered</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="publish-feed-name"
                className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A] mb-1.5"
              >
                Feed Name
              </label>
              <input
                id="publish-feed-name"
                name="feedName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-[#09090B] border border-[#232329] focus:border-[#52525B] focus:outline-none text-[13px] text-[#FAFAFA]"
              />
            </div>

            <div>
              <label
                htmlFor="publish-price-ada"
                className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A] mb-1.5"
              >
                Price per Query (tADA)
              </label>
              <input
                id="publish-price-ada"
                name="priceAda"
                type="number"
                step="0.5"
                min="0.5"
                value={priceAda}
                onChange={(e) => setPriceAda(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-[#09090B] border border-[#232329] focus:border-[#52525B] focus:outline-none text-[13px] font-mono tabular-nums text-[#FAFAFA]"
              />
            </div>
          </div>

          {/* Access Rules */}
          <div className="space-y-4 pt-4 border-t border-[#1E1E22]">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Access Rules (Verified Privately)
            </div>

            <div>
              <label className="block text-[12px] text-[#A1A1AA] mb-2">
                Minimum Verification Tier
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#09090B] border border-[#232329]">
                {TIER_OPTIONS.map((opt) => {
                  const active = minTier === opt.tier;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setMinTier(opt.tier)}
                      className={`py-1.5 rounded text-[12px] transition-colors cursor-pointer ${
                        active
                          ? "bg-[#232329] text-[#FAFAFA] font-medium"
                          : "text-[#71717A] hover:text-[#D4D4D8]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#A1A1AA] mr-1">Allowed Regions:</span>
                {REGION_OPTIONS.map((r) => {
                  const active = (regionMask & r.flag) !== 0;
                  return (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => toggleRegion(r.flag)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#18181B] border-[#FAFAFA] text-[#FAFAFA]"
                          : "bg-[#09090B] border-[#232329] text-[#52525B] hover:text-[#A1A1AA]"
                      }`}
                    >
                      {r.code}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[12px] text-[#A1A1AA]">
                <span>Daily Limit:</span>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  className="w-16 h-8 px-2 rounded bg-[#09090B] border border-[#232329] text-[12px] font-mono tabular-nums text-[#FAFAFA] text-center"
                />
                <span className="text-[#71717A]">/ org</span>
              </div>
            </div>
          </div>

          {/* Automatic Revenue Split */}
          <div className="space-y-2.5 pt-4 border-t border-[#1E1E22]">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#71717A]">
              <span>Automatic Revenue Split</span>
              <span className="font-mono">75 / 20 / 5</span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#232329]">
              <div className="w-[75%] bg-[#FAFAFA]" />
              <div className="w-[20%] bg-[#71717A]" />
              <div className="w-[5%] bg-[#10B981]" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
              <span>● 75% Dataset Owner</span>
              <span>● 20% API Operator</span>
              <span className="text-[#10B981]">● 5% Protocol</span>
            </div>
          </div>

          {/* Bottom Action Row */}
          <div className="pt-4 border-t border-[#1E1E22] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[12px] text-[#A1A1AA]">
              <span>Quality Bond:</span>
              <input
                type="number"
                min="10"
                step="10"
                value={bondAda}
                onChange={(e) => setBondAda(e.target.value)}
                className="w-20 h-9 px-2.5 rounded-md bg-[#09090B] border border-[#232329] font-mono tabular-nums text-[#FAFAFA]"
              />
              <span className="font-mono text-[#71717A]">tADA</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-md bg-[#FAFAFA] text-[#09090B] text-[13px] font-medium hover:bg-zinc-200 disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <span>Lock Bond & Publish</span>
              )}
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-md bg-red-950/30 border border-red-900/50 text-[12px] text-red-200">
              {error}
            </div>
          )}

          {publishedFeed && (
            <div className="px-4 py-3 rounded-md bg-[#0E1512] border border-[#10B981]/30 flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <span className="text-[#E4E4E7]">
                Published <strong>{publishedFeed.name}</strong> ({lovelaceToAdaString(publishedFeed.priceLovelace)} / query).
              </span>
              <button
                type="button"
                onClick={() => onOpenFeedInPortal(publishedFeed.endpointId)}
                className="inline-flex items-center gap-1 text-[#10B981] font-medium hover:underline cursor-pointer"
              >
                <span>Open in Data Feeds</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </form>

        {/* Right Column: Active Feeds & Payouts + Drop-In Middleware */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg bg-[#111113] border border-[#232329] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-[#FAFAFA]">Active Feeds & Payouts</h2>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            </div>

            <div className="divide-y divide-[#1E1E22]">
              {catalog.map((ep) => {
                const status = bondStatuses.find((b) => b.endpointId === ep.endpointId);
                const accrued = status?.accruedRevenueLovelace ?? "0";
                const bond = status?.bondedLovelace ?? ep.slaBondLovelace;
                return (
                  <div
                    key={ep.endpointId}
                    className="py-3 first:pt-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#FAFAFA] truncate">
                        {ep.name}
                      </div>
                      <div className="text-[11px] text-[#71717A] font-mono tabular-nums">
                        Bond: {lovelaceToAdaString(bond)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-mono tabular-nums text-[#FAFAFA]">
                        {lovelaceToAdaString(accrued)}
                      </div>
                      <div className="text-[11px] text-[#71717A]">
                        {BigInt(accrued) > 0n ? "ready" : "settled"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={settlingId !== null}
              onClick={handleSettleAll}
              className="w-full h-9 rounded-md bg-[#18181B] border border-[#27272A] hover:border-[#52525B] text-[12px] font-medium text-[#FAFAFA] transition-colors cursor-pointer"
            >
              {settlingId
                ? "Settling Split..."
                : `Settle ${lovelaceToAdaString(totalAccrued)} Split On-Chain`}
            </button>

            {settleNotice && (
              <div className="text-[12px] text-[#10B981]">{settleNotice}</div>
            )}
          </section>

          <section className="rounded-lg bg-[#111113] border border-[#232329] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-[#FAFAFA]">Drop-In Middleware</h2>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#232329] text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-3 h-3 text-[#10B981]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedCode ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <pre className="p-4 rounded-md bg-[#09090B] border border-[#1E1E22] text-[12px] leading-relaxed font-mono text-[#D4D4D8] overflow-x-auto m-0">
              {MIDDLEWARE_SNIPPET}
            </pre>

            <p className="text-[12px] text-[#71717A] leading-relaxed">
              Intercepts HTTP requests, handles Midnight ZK verification & Cardano x402 payment challenges.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
