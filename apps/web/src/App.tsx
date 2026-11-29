import React, { useCallback, useEffect, useState } from "react";
import type {
  AdvancedVerificationTrace,
  AgentResearchResponse,
  DatasetEndpoint,
  ProviderRegistrationInput,
  QuerySuccessResponse,
  SlaBondStatus,
} from "@zk-turnover/contracts-spec";
import { AppShell, type NavTab } from "./components/AppShell.js";
import { CommandPalette } from "./components/CommandPalette.js";
import { VerifyOnChainSheet } from "./components/VerifyOnChainSheet.js";
import { WalletPassModal } from "./components/WalletPassModal.js";
import {
  createDemoWalletState,
  type ConnectedWalletState,
} from "./lib/cardanoWallet.js";
import {
  getVeilClient,
  type BusinessPassPresetId,
} from "./lib/gatewayClient.js";
import {
  loadHistory,
  saveHistory,
  type HistoryEntry,
} from "./lib/historyStore.js";
import { AiAssistantView } from "./views/AiAssistantView.js";
import { DataFeedsView } from "./views/DataFeedsView.js";
import { HistoryView } from "./views/HistoryView.js";
import { PublishApiView } from "./views/PublishApiView.js";

export const App: React.FC = () => {
  const client = getVeilClient();

  const [activeTab, setActiveTab] = useState<NavTab>("feeds");
  const [catalog, setCatalog] = useState<readonly DatasetEndpoint[]>([]);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>("lk-export-tariff-intel");
  const [bondStatuses, setBondStatuses] = useState<readonly SlaBondStatus[]>([]);

  const [wallet, setWallet] = useState<ConnectedWalletState>(() => createDemoWalletState());
  const [activePassId, setActivePassId] = useState<BusinessPassPresetId>("licensed-sme");
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [latestQueryResult, setLatestQueryResult] = useState<{
    endpoint: DatasetEndpoint;
    params: Record<string, string>;
    response: QuerySuccessResponse;
  } | null>(null);
  const [latestAgentResult, setLatestAgentResult] = useState<AgentResearchResponse | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const [sheetState, setSheetState] = useState<{
    open: boolean;
    title?: string;
    trace: AdvancedVerificationTrace | null;
  }>({ open: false, trace: null });

  const refreshCatalogAndBonds = useCallback(async () => {
    const [feeds, bonds] = await Promise.all([
      client.listCatalog(),
      client.getAllBondStatuses(),
    ]);
    setCatalog(feeds);
    setBondStatuses(bonds);
  }, [client]);

  useEffect(() => {
    void refreshCatalogAndBonds();
  }, [refreshCatalogAndBonds]);

  // Global ⌘K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCommandOpen(false);
        setSheetState((prev) => (prev.open ? { ...prev, open: false } : prev));
        setWalletModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const appendHistory = useCallback((items: HistoryEntry[]) => {
    setHistory((prev) => {
      const next = [...items, ...prev].slice(0, 50);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleRunQuery = async (
    endpoint: DatasetEndpoint,
    params: Record<string, string>,
  ): Promise<QuerySuccessResponse> => {
    const response = await client.executeVerifiedQuery(
      { endpointId: endpoint.endpointId, params },
      { payerAddress: wallet.address, signTx: wallet.signTx },
    );

    setLatestQueryResult({ endpoint, params, response });
    appendHistory([
      {
        id: `q-${Date.now()}`,
        timestamp: new Date().toISOString(),
        kind: "query",
        title: endpoint.name,
        subtitle: Object.values(params).join(" · "),
        endpointId: endpoint.endpointId,
        spentLovelace: response.advancedTrace.cardanoSettlement.split.totalLovelace,
        summaryBadge: response.summaryBadge,
        trace: response.advancedTrace,
      },
    ]);
    await refreshCatalogAndBonds();
    return response;
  };

  const handleRunAgent = async (
    question: string,
    maxBudgetLovelace: string,
  ): Promise<AgentResearchResponse> => {
    const res = await client.runAgentResearch({ question, maxBudgetLovelace });
    setLatestAgentResult(res);

    const newEntries: HistoryEntry[] = res.steps
      .map((s, idx): HistoryEntry | null => {
        const trace = res.traces[idx];
        if (!trace) return null;
        return {
          id: `a-${Date.now()}-${idx}`,
          timestamp: new Date().toISOString(),
          kind: "agent",
          title: `AI Agent · ${s.title}`,
          subtitle: question,
          endpointId: s.endpointId ?? "agent",
          spentLovelace: trace.cardanoSettlement.split.totalLovelace,
          summaryBadge: s.detail,
          trace,
        };
      })
      .filter((x): x is HistoryEntry => x !== null);

    appendHistory(newEntries);
    await refreshCatalogAndBonds();
    return res;
  };

  const handlePublishEndpoint = async (
    input: ProviderRegistrationInput,
  ): Promise<DatasetEndpoint> => {
    const created = await client.registerEndpoint(input);
    await refreshCatalogAndBonds();
    return created;
  };

  const handleSettlePayout = async (endpointId: string) => {
    const result = await client.settleEndpointPayout(endpointId);
    await refreshCatalogAndBonds();
    return result;
  };

  const handleSelectPass = async (presetId: BusinessPassPresetId) => {
    await client.switchBusinessPass(presetId);
    setActivePassId(presetId);
  };

  const handleInspectTrace = (title: string, trace: AdvancedVerificationTrace) => {
    setSheetState({ open: true, title, trace });
  };

  const handleToggleAdvancedView = () => {
    if (sheetState.open) {
      setSheetState((prev) => ({ ...prev, open: false }));
      return;
    }
    const availableTrace =
      latestQueryResult?.response.advancedTrace ??
      latestAgentResult?.traces[0] ??
      history[0]?.trace ??
      null;
    if (availableTrace) {
      setSheetState({
        open: true,
        title: latestQueryResult?.endpoint.name ?? history[0]?.title ?? "Latest Query",
        trace: availableTrace,
      });
    }
  };

  const passSummary = client.getActiveCredentialSummary();
  const agentSessionSpent = history
    .filter((h) => h.kind === "agent")
    .reduce((acc, h) => acc + BigInt(h.spentLovelace), 0n);

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        historyCount={history.length}
        wallet={wallet}
        passTierLabel={passSummary.tierLabel}
        passRegionsLabel={passSummary.regionsLabel}
        clientMode={client.mode}
        onOpenWalletModal={() => setWalletModalOpen(true)}
      >
        {activeTab === "feeds" && (
          <DataFeedsView
            catalog={catalog}
            selectedEndpointId={selectedEndpointId}
            onSelectEndpoint={setSelectedEndpointId}
            advancedView={sheetState.open}
            onToggleAdvancedView={handleToggleAdvancedView}
            onOpenSearch={() => setCommandOpen(true)}
            onOpenWalletModal={() => setWalletModalOpen(true)}
            onRunQuery={handleRunQuery}
            latestResult={latestQueryResult}
            onInspectTrace={handleInspectTrace}
          />
        )}

        {activeTab === "agent" && (
          <AiAssistantView
            onRunAgent={handleRunAgent}
            latestAgentResult={latestAgentResult}
            sessionSpentLovelace={agentSessionSpent}
            onInspectTrace={handleInspectTrace}
          />
        )}

        {activeTab === "publish" && (
          <PublishApiView
            catalog={catalog}
            bondStatuses={bondStatuses}
            sessionQueryCount={history.length}
            onPublishEndpoint={handlePublishEndpoint}
            onSettlePayout={handleSettlePayout}
            onOpenFeedInPortal={(id) => {
              setSelectedEndpointId(id);
              setActiveTab("feeds");
            }}
          />
        )}

        {activeTab === "history" && (
          <HistoryView
            entries={history}
            onInspectTrace={handleInspectTrace}
            onGoToFeeds={() => setActiveTab("feeds")}
          />
        )}
      </AppShell>

      <VerifyOnChainSheet
        open={sheetState.open}
        title={sheetState.title}
        trace={sheetState.trace}
        onClose={() => setSheetState((prev) => ({ ...prev, open: false }))}
      />

      <WalletPassModal
        open={walletModalOpen}
        wallet={wallet}
        activePassId={activePassId}
        clientMode={client.mode}
        onWalletConnected={setWallet}
        onSelectPass={handleSelectPass}
        onClose={() => setWalletModalOpen(false)}
      />

      <CommandPalette
        open={commandOpen}
        catalog={catalog}
        onClose={() => setCommandOpen(false)}
        onNavigate={setActiveTab}
        onSelectFeed={(id) => {
          setSelectedEndpointId(id);
          setActiveTab("feeds");
        }}
        onOpenWallet={() => setWalletModalOpen(true)}
      />
    </>
  );
};
