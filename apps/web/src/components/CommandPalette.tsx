import React, { useEffect, useState } from "react";
import { Activity, Bot, Clock, Search, Shield, Sparkles, X } from "lucide-react";
import type { DatasetEndpoint } from "@zk-turnover/contracts-spec";
import type { NavTab } from "./AppShell.js";

interface CommandPaletteProps {
  open: boolean;
  catalog: readonly DatasetEndpoint[];
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onSelectFeed: (endpointId: string) => void;
  onOpenWallet: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  catalog,
  onClose,
  onNavigate,
  onSelectFeed,
  onOpenWallet,
}) => {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedFeeds = catalog.filter(
    (ep) =>
      !q ||
      ep.name.toLowerCase().includes(q) ||
      ep.category.toLowerCase().includes(q) ||
      ep.providerName.toLowerCase().includes(q),
  );

  const navActions: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; run: () => void }[] = [
    { id: "nav-feeds", label: "Go to Data Feeds", icon: Activity, run: () => onNavigate("feeds") },
    { id: "nav-agent", label: "Go to AI Assistant", icon: Bot, run: () => onNavigate("agent") },
    { id: "nav-publish", label: "Go to Publish API", icon: Sparkles, run: () => onNavigate("publish") },
    { id: "nav-history", label: "Go to Query History", icon: Clock, run: () => onNavigate("history") },
    { id: "nav-wallet", label: "Manage Wallet & Business Pass", icon: Shield, run: onOpenWallet },
  ].filter((a) => !q || a.label.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command menu"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-xl bg-[#0C0C0E] border border-[#27272A] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#232329] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#71717A]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a data feed or workspace view..."
            className="flex-1 bg-transparent text-[13px] text-[#FAFAFA] placeholder-[#52525B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-[#71717A] hover:text-[#FAFAFA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 space-y-3">
          {matchedFeeds.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
                Commercial Data Feeds
              </div>
              {matchedFeeds.map((ep) => (
                <button
                  key={ep.endpointId}
                  type="button"
                  onClick={() => {
                    onSelectFeed(ep.endpointId);
                    onClose();
                  }}
                  className="w-full px-2.5 py-2 rounded-md text-left hover:bg-[#18181B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-[13px] text-[#FAFAFA]">{ep.name}</div>
                    <div className="text-[11px] text-[#71717A]">{ep.providerName}</div>
                  </div>
                  <span className="text-[11px] font-mono text-[#A1A1AA]">{ep.category}</span>
                </button>
              ))}
            </div>
          )}

          {navActions.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
                Actions
              </div>
              {navActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      act.run();
                      onClose();
                    }}
                    className="w-full px-2.5 py-2 rounded-md text-left hover:bg-[#18181B] flex items-center gap-2.5 text-[13px] text-[#D4D4D8] hover:text-[#FAFAFA] transition-colors cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#71717A]" />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedFeeds.length === 0 && navActions.length === 0 && (
            <div className="py-8 text-center text-[12px] text-[#52525B]">
              No matching feeds or commands.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
