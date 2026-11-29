import React from "react";
import { ArrowUpRight, Clock } from "lucide-react";
import {
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
} from "@zk-turnover/contracts-spec";
import { formatTimeShort, type HistoryEntry } from "../lib/historyStore.js";

interface HistoryViewProps {
  entries: readonly HistoryEntry[];
  onInspectTrace: (title: string, trace: AdvancedVerificationTrace) => void;
  onGoToFeeds: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onInspectTrace,
  onGoToFeeds,
}) => {
  return (
    <div className="max-w-[1160px] mx-auto px-8 py-8 space-y-6">
      <header>
        <h1 className="text-[24px] font-semibold tracking-tight text-[#FAFAFA]">History</h1>
        <p className="mt-1 text-[13px] text-[#71717A]">
          Local session log of your private queries. Providers never receive a linked query history.
        </p>
      </header>

      {entries.length === 0 ? (
        <div className="rounded-lg bg-[#111113] border border-[#232329] px-6 py-14 text-center space-y-3">
          <Clock className="w-5 h-5 text-[#52525B] mx-auto" />
          <div className="text-[14px] text-[#A1A1AA]">No queries recorded in this session yet.</div>
          <button
            type="button"
            onClick={onGoToFeeds}
            className="px-4 py-2 rounded-md bg-[#FAFAFA] text-[#09090B] text-[12px] font-medium hover:bg-zinc-200 cursor-pointer"
          >
            Browse Data Feeds
          </button>
        </div>
      ) : (
        <div className="rounded-lg bg-[#111113] border border-[#232329] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1E1E22] text-[11px] uppercase tracking-wider text-[#71717A]">
                <th className="py-3 px-5 font-medium">Time</th>
                <th className="py-3 px-5 font-medium">Query / Feed</th>
                <th className="py-3 px-5 font-medium">Privacy Status</th>
                <th className="py-3 px-5 font-medium text-right">Paid</th>
                <th className="py-3 px-5 font-medium text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1E22] text-[13px]">
              {entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#141417] transition-colors">
                  <td className="py-3.5 px-5 font-mono text-[12px] text-[#71717A] whitespace-nowrap">
                    {formatTimeShort(entry.timestamp)}
                  </td>
                  <td className="py-3.5 px-5">
                    <div className="font-medium text-[#FAFAFA]">{entry.title}</div>
                    <div className="text-[12px] text-[#71717A] truncate max-w-[380px]">
                      {entry.subtitle}
                    </div>
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-[12px] text-[#10B981]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      Identity hidden
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#E4E4E7] whitespace-nowrap">
                    {lovelaceToAdaString(entry.spentLovelace)}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectTrace(entry.title, entry.trace)}
                      className="inline-flex items-center gap-1 text-[12px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                    >
                      <span>Verify On-Chain</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
