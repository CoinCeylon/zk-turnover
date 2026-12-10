import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AdvancedVerificationTrace,
  DatasetEndpoint,
  RuntimeMode,
} from "@zk-turnover/contracts-spec";
import type { DeliveryReceipt } from "../crypto/receiptSigner.js";

export interface StoredNullifierRecord {
  nullifierHash: string;
  endpointId: string;
  policyId: string;
  cardanoTxHash: string | null;
  status: "pending" | "redeemed";
  verifiedAt: string;
  mode: RuntimeMode;
}

export interface StoredReceiptRecord {
  nullifierHash: string;
  endpointId: string;
  cardanoTxHash: string;
  explorerUrl: string;
  lovelace: string;
  receipt: DeliveryReceipt;
  trace: AdvancedVerificationTrace;
  createdAt: number;
}

export class SqliteGatewayStore {
  private readonly db: DatabaseSync;

  constructor(sqlitePath: string) {
    if (sqlitePath !== ":memory:") {
      mkdirSync(dirname(sqlitePath), { recursive: true });
    }
    this.db = new DatabaseSync(sqlitePath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS endpoints (
        endpoint_id TEXT PRIMARY KEY,
        config_json TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS spent_nullifiers (
        nullifier_hash TEXT PRIMARY KEY,
        endpoint_id TEXT NOT NULL,
        policy_id TEXT NOT NULL,
        cardano_tx_hash TEXT,
        status TEXT NOT NULL,
        verified_at TEXT NOT NULL,
        mode TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS receipts (
        nullifier_hash TEXT PRIMARY KEY,
        endpoint_id TEXT NOT NULL,
        cardano_tx_hash TEXT NOT NULL,
        explorer_url TEXT NOT NULL,
        lovelace TEXT NOT NULL,
        receipt_json TEXT NOT NULL,
        trace_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  seedEndpoints(endpoints: readonly DatasetEndpoint[]): void {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO endpoints (endpoint_id, config_json, sort_order, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const now = Date.now();
    endpoints.forEach((ep, idx) => {
      stmt.run(ep.endpointId, JSON.stringify(ep), idx, now + idx);
    });
  }

  insertEndpoint(endpoint: DatasetEndpoint): void {
    const stmt = this.db.prepare(`
      INSERT INTO endpoints (endpoint_id, config_json, sort_order, created_at)
      VALUES (?, ?, -1, ?)
    `);
    stmt.run(endpoint.endpointId, JSON.stringify(endpoint), Date.now());
  }

  getEndpoint(endpointId: string): DatasetEndpoint | undefined {
    const stmt = this.db.prepare(`SELECT config_json FROM endpoints WHERE endpoint_id = ?`);
    const row = stmt.get(endpointId) as { config_json: string } | undefined;
    return row ? (JSON.parse(row.config_json) as DatasetEndpoint) : undefined;
  }

  listEndpoints(): DatasetEndpoint[] {
    const stmt = this.db.prepare(
      `SELECT config_json FROM endpoints ORDER BY sort_order ASC, created_at DESC`,
    );
    const rows = stmt.all() as Array<{ config_json: string }>;
    return rows.map((row) => JSON.parse(row.config_json) as DatasetEndpoint);
  }

  hasNullifier(nullifierHash: string): boolean {
    const stmt = this.db.prepare(
      `SELECT 1 AS found FROM spent_nullifiers WHERE nullifier_hash = ?`,
    );
    return stmt.get(nullifierHash) !== undefined;
  }

  tryReserveNullifier(
    nullifierHash: string,
    endpointId: string,
    policyId: string,
    mode: RuntimeMode,
  ): boolean {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO spent_nullifiers (
        nullifier_hash, endpoint_id, policy_id, cardano_tx_hash, status, verified_at, mode
      ) VALUES (?, ?, ?, NULL, 'pending', ?, ?)
    `);
    const res = stmt.run(nullifierHash, endpointId, policyId, new Date().toISOString(), mode);
    return res.changes === 1;
  }

  finalizeNullifier(nullifierHash: string, cardanoTxHash: string): void {
    const stmt = this.db.prepare(`
      UPDATE spent_nullifiers
      SET cardano_tx_hash = ?, status = 'redeemed', verified_at = ?
      WHERE nullifier_hash = ?
    `);
    stmt.run(cardanoTxHash, new Date().toISOString(), nullifierHash);
  }

  releaseNullifier(nullifierHash: string): void {
    const stmt = this.db.prepare(`
      DELETE FROM spent_nullifiers WHERE nullifier_hash = ? AND status = 'pending'
    `);
    stmt.run(nullifierHash);
  }

  countNullifiers(): number {
    const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM spent_nullifiers`).get() as
      | { cnt: number }
      | undefined;
    return row?.cnt ?? 0;
  }

  saveReceipt(record: StoredReceiptRecord): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO receipts (
        nullifier_hash, endpoint_id, cardano_tx_hash, explorer_url,
        lovelace, receipt_json, trace_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      record.nullifierHash,
      record.endpointId,
      record.cardanoTxHash,
      record.explorerUrl,
      record.lovelace,
      JSON.stringify(record.receipt),
      JSON.stringify(record.trace),
      record.createdAt,
    );
  }

  getReceipt(nullifierHash: string): StoredReceiptRecord | undefined {
    const stmt = this.db.prepare(`SELECT * FROM receipts WHERE nullifier_hash = ?`);
    const row = stmt.get(nullifierHash) as Record<string, unknown> | undefined;
    return row ? this.mapReceiptRow(row) : undefined;
  }

  listReceipts(limit = 50): StoredReceiptRecord[] {
    const stmt = this.db.prepare(`SELECT * FROM receipts ORDER BY created_at DESC LIMIT ?`);
    const rows = stmt.all(limit) as Array<Record<string, unknown>>;
    return rows.map((row) => this.mapReceiptRow(row));
  }

  private mapReceiptRow(row: Record<string, unknown>): StoredReceiptRecord {
    return {
      nullifierHash: String(row["nullifier_hash"]),
      endpointId: String(row["endpoint_id"]),
      cardanoTxHash: String(row["cardano_tx_hash"]),
      explorerUrl: String(row["explorer_url"]),
      lovelace: String(row["lovelace"]),
      receipt: JSON.parse(String(row["receipt_json"])) as DeliveryReceipt,
      trace: JSON.parse(String(row["trace_json"])) as AdvancedVerificationTrace,
      createdAt: Number(row["created_at"]),
    };
  }
}
