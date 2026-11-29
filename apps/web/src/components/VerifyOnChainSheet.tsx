import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  X,
  ArrowRight,
  Layers,
} from "lucide-react";
import {
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
} from "@zk-turnover/contracts-spec";

interface VerifyOnChainSheetProps {
  open: boolean;
  title?: string;
  trace: AdvancedVerificationTrace | null;
  onClose: () => void;
}

function truncateHash(value: string, lead = 10, tail = 6): string {
  if (value.length <= lead + tail + 3) return value;
  return `${value.slice(0, lead)}...${value.slice(-tail)}`;
}

export const VerifyOnChainSheet: React.FC<VerifyOnChainSheetProps> = ({
  open,
  title,
  trace,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open || !trace) return null;

  const { http402Challenge, midnightProof, cardanoSettlement } = trace;
  const [ownerBps, operatorBps, protocolBps] = cardanoSettlement.split.splitBps;

  const challengeSnippet = JSON.stringify(
    {
      status: http402Challenge.status,
      scheme: http402Challenge.payment.scheme,
      network: http402Challenge.payment.network,
      amountLovelace: http402Challenge.payment.amountLovelace,
      policyId: http402Challenge.privacy.policy.policyId,
      payToAddress: truncateHash(http402Challenge.payment.payToAddress, 14, 8),
    },
    null,
    2,
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(http402Challenge, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS environments
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="On-Chain and Privacy Verification"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] h-full bg-[#0C0C0E] border-l border-[#27272A] flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="px-6 py-5 border-b border-[#232329] flex items-start justify-between gap-4 sticky top-0 bg-[#0C0C0E]/95 backdrop-blur-sm z-10">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-[#FAFAFA]">
              On-Chain & Privacy Verification
            </h2>
            <p className="mt-0.5 text-[12px] text-[#71717A]">
              {title ? `Technical audit trail for ${title}` : "Midnight ZK proof & Cardano Preprod settlement"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification panel"
            className="p-1.5 rounded-md border border-[#232329] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-[#3F3F46] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Single-Line 3-Step Confirmation Rail (Never Wraps) */}
          <div className="px-3.5 py-2.5 rounded-lg bg-[#111113] border border-[#232329] flex items-center justify-between gap-2 text-[11px] font-mono whitespace-nowrap overflow-x-auto">
            <span className="text-[#A1A1AA]">1. HTTP 402</span>
            <ArrowRight className="w-3 h-3 text-[#52525B] shrink-0" />
            <span className="text-[#10B981] flex items-center gap-1">
              2. Midnight ZK <Check className="w-3 h-3" />
            </span>
            <ArrowRight className="w-3 h-3 text-[#52525B] shrink-0" />
            <span className="text-[#10B981] flex items-center gap-1">
              3. Cardano Preprod <Check className="w-3 h-3" />
            </span>
          </div>

          {/* Section 1: Midnight Zero-Knowledge Proof */}
          <section className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E1E22] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[#FAFAFA]">
                <ShieldCheck className="w-4 h-4 text-[#A1A1AA]" />
                <span>Midnight Zero-Knowledge Proof</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#10B981] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                Valid · {midnightProof.mode === "mock" ? "local mock" : "Docker Proof Server"}
              </span>
            </div>

            <dl className="divide-y divide-[#1C1C20] text-[12px]">
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#71717A]">Policy ID</dt>
                <dd className="font-mono text-[#E4E4E7] truncate">{midnightProof.policyId}</dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#71717A]">Unlinkable Nullifier</dt>
                <dd className="font-mono text-[#E4E4E7]" title={midnightProof.nullifierHash}>
                  0x{truncateHash(midnightProof.nullifierHash, 8, 6)}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#71717A]">Issuer Merkle Root</dt>
                <dd className="font-mono text-[#E4E4E7]" title={midnightProof.issuerMerkleRoot}>
                  0x{truncateHash(midnightProof.issuerMerkleRoot, 8, 6)}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#71717A]">Epoch Day</dt>
                <dd className="font-mono tabular-nums text-[#E4E4E7]">
                  {http402Challenge.privacy.currentEpoch} (max {http402Challenge.privacy.policy.maxCallsPerEpoch}/day)
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4 bg-[#0E1311]">
                <dt className="text-[#A1A1AA]">Corporate Identity Exposed</dt>
                <dd className="font-mono font-medium text-[#10B981]">
                  None (0% — Shielded)
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 2: Cardano x402 Settlement & Aiken Split */}
          <section className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E1E22] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[#FAFAFA]">
                <Layers className="w-4 h-4 text-[#A1A1AA]" />
                <span>Cardano Settlement</span>
              </div>
              <span className="text-[11px] font-mono text-[#71717A] border border-[#232329] rounded px-2 py-0.5">
                sla_revenue_vault.ak
              </span>
            </div>

            <div className="p-4 space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[#71717A]">
                  Automated Aiken Split
                </span>
                <span className="text-[12px] font-mono tabular-nums text-[#FAFAFA]">
                  {lovelaceToAdaString(cardanoSettlement.split.totalLovelace)}{" "}
                  <span className="text-[#71717A]">
                    ({Number(cardanoSettlement.split.totalLovelace).toLocaleString()} lovelace)
                  </span>
                </span>
              </div>

              {/* Thin Crisp Proportion Bar */}
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#232329]">
                <div
                  style={{ width: `${ownerBps / 100}%` }}
                  className="bg-[#FAFAFA] h-full"
                  title={`Dataset Owner: ${ownerBps / 100}%`}
                />
                <div
                  style={{ width: `${operatorBps / 100}%` }}
                  className="bg-[#71717A] h-full"
                  title={`API Operator: ${operatorBps / 100}%`}
                />
                <div
                  style={{ width: `${protocolBps / 100}%` }}
                  className="bg-[#10B981] h-full"
                  title={`Protocol: ${protocolBps / 100}%`}
                />
              </div>

              <div className="grid grid-cols-3 gap-3 text-[11px]">
                <div>
                  <div className="flex items-center gap-1.5 text-[#A1A1AA]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FAFAFA]" />
                    <span>{ownerBps / 100}% Owner</span>
                  </div>
                  <div className="mt-0.5 pl-3 font-mono tabular-nums text-[#FAFAFA]">
                    {lovelaceToAdaString(cardanoSettlement.split.datasetOwnerLovelace)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[#A1A1AA]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#71717A]" />
                    <span>{operatorBps / 100}% Operator</span>
                  </div>
                  <div className="mt-0.5 pl-3 font-mono tabular-nums text-[#FAFAFA]">
                    {lovelaceToAdaString(cardanoSettlement.split.apiOperatorLovelace)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[#A1A1AA]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    <span>{protocolBps / 100}% Protocol</span>
                  </div>
                  <div className="mt-0.5 pl-3 font-mono tabular-nums text-[#FAFAFA]">
                    {lovelaceToAdaString(cardanoSettlement.split.protocolTreasuryLovelace)}
                  </div>
                </div>
              </div>

              {/* Tx Hash + CExplorer CTA */}
              <div className="pt-3 border-t border-[#1E1E22] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#71717A]">Transaction Hash</div>
                  <div
                    className="text-[12px] font-mono text-[#E4E4E7] truncate"
                    title={cardanoSettlement.txHash}
                  >
                    {truncateHash(cardanoSettlement.txHash, 10, 8)}
                  </div>
                </div>
                <a
                  href={cardanoSettlement.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FAFAFA] text-[#09090B] text-[12px] font-medium hover:bg-zinc-200 transition-colors whitespace-nowrap"
                >
                  <span>Open Preprod CExplorer</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </section>

          {/* Section 3: Raw HTTP 402 Payment Challenge */}
          <section className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#1E1E22] flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#A1A1AA]">
                HTTP 402 Payment Challenge
              </span>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-[#232329] text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-[#3F3F46] transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="p-4 bg-[#09090B] text-[11.5px] leading-relaxed font-mono text-[#D4D4D8] overflow-x-auto m-0">
              {challengeSnippet}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
