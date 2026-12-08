# Veil402 — Complete Manual Testing Guide

This guide walks you step-by-step through manually testing **every feature** across the **Web Portal**, **API Gateway**, **Midnight Privacy**, and **Cardano Settlement** on the `dev` branch.

---

## 0. Start the Project (2 Terminals)

### Terminal 1 — Start the API Gateway (`http://localhost:4000`)
```powershell
cd "e:\Documents\Projects\UniHack 2026\zk-turnover"
$env:GATEWAY_PORT = "4000"
$env:MIDNIGHT_MODE = "live"
$env:MIDNIGHT_ALLOW_LOCAL_FALLBACK = "true"
$env:CARDANO_MODE = "mock"
$env:SQLITE_PATH = "./data/manual-qa.sqlite"
node packages/api-gateway/dist/index.js
```
**Expected:** Logs `[api-gateway] Active adapters: { midnight: 'live', cardano: 'mock' }` and `Listening on http://localhost:4000`.

### Terminal 2 — Start the Web Portal (`http://localhost:3000`)
```powershell
cd "e:\Documents\Projects\UniHack 2026\zk-turnover"
$env:VITE_GATEWAY_MODE = "live"
$env:VITE_GATEWAY_URL = "http://localhost:4000"
npm run dev:web
```
**Expected:** Opens at **`http://localhost:3000/`**. Top-left sidebar badge reads **`LIVE`**.

---

## 1. Data Feeds & Non-Technical Default View (`http://localhost:3000/`)

1. **Verify Clean Default View:**
   - Confirm the 3 commercial feed cards appear:
     - *Sri Lanka Export & EU Tariff Intelligence* (`2 tADA / query`)
     - *Verified SME Corporate Risk & Sanctions Snapshot* (`3 tADA / query`)
     - *Licensed Regulatory & PDPA AI Legal Brief* (`1.5 tADA / query`)
   - Confirm **zero** raw hashes (`0x...`) or wallet addresses appear on the main screen.
2. **Test Export Tariff Feed:**
   - Select **Sri Lanka Export & EU Tariff Intelligence**.
   - Leave or edit **Commodity** (e.g., `Pure Ceylon Black Tea`) and **Destination** (`EU`).
   - Click **Run Query · 2 tADA**.
   - **Expected:** 3-step plain-English progress indicator runs → Verified Report appears with KPIs (`0.0%`, `Low`, `16.2 hrs`, `$6.45 / kg`) and a plain-English Recommendation.
3. **Test SME Risk & PDPA Feeds (Dynamic Form Inputs):**
   - Click **Verified SME Corporate Risk & Sanctions Snapshot** → confirm inputs switch to **Entity Code** (`PV-88421-LK`) and **Jurisdiction** (`LK`). Click **Run Query · 3 tADA** → confirm `A-`, `Clear`, `29 days`, `LKR 12,500,000`.
   - Click **Licensed Regulatory & PDPA AI Legal Brief** → confirm input switches to **Topic**. Click **Run Query · 1.5 tADA** → confirm `PDPA 2022`, `Safeguards`, `Minimized`, `3 Actions`.

---

## 2. Verify On-Chain Sheet (Judges' Technical X-Ray)

1. Click **Verify On-Chain ↗** on any completed report (or click **Advanced View: Off** in the top right).
2. **Expected inside the right slide-over sheet:**
   - **Single-line 3-step rail:** `1. HTTP 402 → 2. Midnight ZK ✓ → 3. Cardano Preprod ✓`
   - **Midnight Zero-Knowledge Proof:** Policy ID, Unlinkable Nullifier (`0x...`), Issuer Merkle Root (`0x...`), and highlighted green row **`Corporate Identity Exposed: None (0% — Shielded)`**.
   - **Cardano Settlement (`sla_revenue_vault.ak`):** Stacked **75% / 20% / 5%** split bar (e.g., for `2 tADA`: `1.5 tADA` Owner / `0.4 tADA` Operator / `0.1 tADA` Protocol), Transaction Hash, and **Open Preprod CExplorer ↗** button.
   - **HTTP 402 Payment Challenge:** Formatted JSON with **Copy** button (clicking changes label to **Copied**).
3. Press `Esc` or click `×` to close.

---

## 3. Midnight Privacy Policy Enforcement (Business Pass Switching)

1. Click **Business Pass** in the bottom-left sidebar.
2. Select **Academic Researcher (LK)** (`Tier 1 · Academic`), then close the modal.
3. Go to **Data Feeds**:
   - Try **Sri Lanka Export & EU Tariff Intelligence** (requires Tier 2) → click **Run Query · 2 tADA**.
   - **Expected:** Clean inline rejection banner: *Access privately declined by endpoint policy* (`licenseTier 1 < required 2`).
   - Try **Licensed Regulatory & PDPA AI Legal Brief** (requires Tier 1) → click **Run Query · 1.5 tADA** → **Succeeds**.
4. Open **Business Pass** again, switch to **Enterprise Desk (US Only)** (`Tier 3 · US`), and close.
   - Try **Sri Lanka Export & EU Tariff Intelligence** (LK/EU/UK only) → **Rejected** (`jurisdiction not permitted`).
   - Try **Verified SME Corporate Risk & Sanctions Snapshot** (Global) → **Succeeds**.
5. Switch **Business Pass** back to **Licensed Business (LK + EU)** before continuing.

---

## 4. Autonomous AI Assistant (`AI Assistant` Tab)

1. Click **AI Assistant** in the left sidebar.
2. Click **Ask** on the default prompt (or click a preset chip like **SME supplier risk lookup**).
3. **Expected:**
   - **Research Brief** renders a clean plain-English **Executive Summary** (no raw `###` or `**` Markdown symbols) and side-by-side sourced evidence columns with per-source prices.
   - **Zero raw hashes** appear in the main brief; clicking **Verify On-Chain ↗** opens the proof sheet.
   - Right **Activity** timeline marks all 4 steps complete (`0.2s → 3.1s`) with source-level verify buttons.
   - **Session Budget** bar updates (`3.5 tADA / 10 tADA` or `4.5 tADA / 10 tADA`).
4. **Test Budget Guardrail:** Select the **`5 tADA`** cap button, then run a 3-source query (e.g., *"Compare EU tariff risk for Ceylon cinnamon vs black tea and check counterparty risk for Serendib Spices Ltd"*, costing `7 tADA`) → confirm it stops cleanly at the budget cap. Switch cap back to `10 tADA`.

---

## 5. Publish API & Aiken Revenue Settlement (`Publish API` Tab)

1. Click **Publish API** in the left sidebar.
2. Verify the top 4-column stat strip (`Queries Served`, `Ready to Settle`, `Quality Bond Locked`, `Buyer Identity Leaks = 0`).
3. Click **Copy** on **Drop-In Middleware** → confirm **Copied**.
4. Fill in a custom feed (or keep default *Sri Lanka Freight & Customs Index*, `2.0 tADA`, `50 tADA` bond) and click **Lock Bond & Publish**.
   - **Expected:** Green confirmation banner appears + **Active Feeds & Payouts** & **Quality Bond Locked** update immediately.
5. Click **Open in Data Feeds →**, then click **Run Query · 2 tADA** on your newly published feed → confirm it executes live and returns a clean 4-KPI Verified Output card.
6. Return to **Publish API** and click **Settle ... Split On-Chain** → confirm green settlement message and `Ready to Settle` resets to `0 tADA`.

---

## 6. History & `⌘K` Command Palette

1. Click **History** in the left sidebar → verify all executed Data Feed and AI Agent queries appear with timestamps, `Identity hidden`, paid `tADA`, and working **Verify On-Chain ↗** links.
2. Press **`Ctrl+K`** (or **`⌘K`** on Mac) → type `PDPA` → press `Enter` or click the feed to jump straight to it.

---

## 7. API Gateway Console & Automated Security Checks (`http://localhost:4000/`)

1. Open **`http://localhost:4000/`** in your browser → click all 3 interactive buttons:
   - **1. Test HTTP 402 Challenge** → returns `HTTP 402` challenge JSON.
   - **2. Run Paid Query (ZK + x402)** → returns `HTTP 200` + `AdvancedVerificationTrace` + Ed25519 receipt.
   - **3. Run AI Research Agent** → returns synthesized multi-query response.
2. Verify **`GET http://localhost:4000/api/receipts`** shows signed Ed25519 delivery receipts.
3. Run the automated security & integration suites in terminal:
```powershell
cd "e:\Documents\Projects\UniHack 2026\zk-turnover"
npm run test:all
node packages/api-gateway/dist/scripts/smoke.js
```
**Expected:** `contracts-spec` (6/6), `midnight-privacy` (2/2), `cardano-settlement` (2/2), `api-gateway` (11/11), and Gateway smoke (7/7 — including **Replay Attack Blocked `NULLIFIER_REPLAY`** and **Tampered Linkage Rejected `PROOF_PAYMENT_LINKAGE_MISMATCH`**) all pass.

---

## 8. Cardano Aiken Preprod Wallet Demo (`packages/cardano-settlement/wallet-demo`)

1. Run offline Plutus V3 validator tests (35/35):
```powershell
cd "e:\Documents\Projects\UniHack 2026\zk-turnover\packages\cardano-settlement\wallet-demo"
npm test
```
2. *(Optional with Eternl Preprod browser extension + test ADA)* Start the Cardano SLA Vault demo UI:
```powershell
npm run dev
```
Connect **Eternl (Preprod)** to create a real on-chain SLA bond UTxO at `sla_revenue_vault.ak` and verify the transaction hash on `preprod.cardanoscan.io` / `preprod.cexplorer.io`.

---

## 9. Optional: Live Docker Midnight Proof Server Check

If **Docker Desktop** is running:
```powershell
cd "e:\Documents\Projects\UniHack 2026\zk-turnover"
docker compose --profile midnight up -d
# Verify health at http://localhost:6300/health
```
