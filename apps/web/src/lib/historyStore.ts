import type { AdvancedVerificationTrace } from "@zk-turnover/contracts-spec";

export interface HistoryEntry {
  id: string;
  timestamp: string;
  kind: "query" | "agent";
  title: string;
  subtitle: string;
  endpointId: string;
  spentLovelace: string;
  summaryBadge: string;
  trace: AdvancedVerificationTrace;
}

const STORAGE_KEY = "veil402_session_history_v1";

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as HistoryEntry[];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 50)));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return iso;
  }
}
