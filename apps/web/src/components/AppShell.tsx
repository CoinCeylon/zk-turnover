import React from "react";
import {
  Activity,
  Bot,
  Clock,
  Layers,
  Shield,
  Sparkles,
  Wallet,
  AlertTriangle,
} from "lucide-react";
import type { ConnectedWalletState } from "../lib/cardanoWallet.js";

export type NavTab = "feeds" | "agent" | "publish" | "history";

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  historyCount: number;
  wallet: ConnectedWalletState;
  passTierLabel: string;
  passRegionsLabel: string;
  clientMode: "mock" | "live";
  onOpenWalletModal: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "feeds", label: "Data Feeds", icon: Activity },
  { id: "agent", label: "AI Assistant", icon: Bot },
  { id: "publish", label: "Publish API", icon: Sparkles },
  { id: "history", label: "History", icon: Clock },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  historyCount,
  wallet,
  passTierLabel,
  passRegionsLabel,
  clientMode,
  onOpenWalletModal,
  children,
}) => {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex">
      {/* Slim 220px Linear-style Left Sidebar */}
      <aside className="w-[224px] shrink-0 bg-[#09090B] border-r border-[#232329] flex flex-col justify-between sticky top-0 h-screen">
        <div>
          {/* Minimal Brand Header */}
          <div className="h-14 px-5 flex items-center justify-between border-b border-[#18181B]">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-md border border-[#3F3F46] bg-[#141417] flex items-center justify-center">
                <Shield className="w-3.5 h-3.5 text-[#FAFAFA]" strokeWidth={1.75} />
              </div>
              <span className="text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
                Veil402
              </span>
            </div>
            <span
              title={clientMode === "mock" ? "Running local contracts-spec mocks" : "Connected to live Gateway"}
              className="text-[10px] font-mono uppercase tracking-wider text-[#71717A] border border-[#232329] rounded px-1.5 py-0.5"
            >
              {clientMode}
            </span>
          </div>

          {/* Workspace Navigation */}
          <div className="px-3 pt-5">
            <div className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
              Workspace
            </div>
            <nav className="space-y-0.5" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-[13px] transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#18181B] text-[#FAFAFA] font-medium"
                        : "text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#111113]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 ${isActive ? "text-[#FAFAFA]" : "text-[#71717A]"}`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.id === "history" && historyCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-[#71717A] bg-[#141417] border border-[#232329] rounded px-1.5 py-0.2">
                        {historyCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Pinned Bottom Utility Area: Business Pass + Wallet */}
        <div className="p-3 border-t border-[#18181B] space-y-2">
          <button
            type="button"
            onClick={onOpenWalletModal}
            className="w-full text-left p-2.5 rounded-lg bg-[#111113] border border-[#232329] hover:border-[#3F3F46] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
              <span className="text-[12px] font-medium text-[#FAFAFA] truncate">
                Business Pass
              </span>
            </div>
            <div className="mt-0.5 pl-3.5 text-[11px] text-[#71717A] truncate">
              Identity hidden · {passRegionsLabel}
            </div>
            <div className="mt-1 pl-3.5 text-[10px] text-[#52525B] truncate">{passTierLabel}</div>
          </button>

          <button
            type="button"
            onClick={onOpenWalletModal}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-md text-[12px] text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#111113] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              {wallet.isPreprod ? (
                <Wallet className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
              <span className="truncate">{wallet.label}</span>
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                wallet.isPreprod ? "bg-[#10B981]" : "bg-amber-400"
              }`}
            />
          </button>
        </div>
      </aside>

      {/* Main Uncluttered Content Canvas */}
      <main className="flex-1 min-w-0 bg-[#09090B]">{children}</main>
    </div>
  );
};

export const EmptyBrandIcon = Layers;
