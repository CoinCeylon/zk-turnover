# Veil402 (`CoinCeylon/zk-turnover`)

**ZK-Gated Pay-Per-Call API & Data Marketplace** built for **UniHack 2026 Sri Lanka** (*Blockchain for Real-World Adoption* — Business & Digital Services + Privacy & Trusted Applications).

> **Zero subscriptions. Zero corporate identity leakage. Native `HTTP 402` per-query settlement on Cardano, gated by Midnight zero-knowledge proofs.**

* **2–4 Minute Demo Video:** `ADD_YOUR_UNLISTED_YOUTUBE_OR_DRIVE_LINK_HERE` *(recorded from [docs/DEMO_VIDEO_SCRIPT.md](docs/DEMO_VIDEO_SCRIPT.md))*
* **Manual QA Guide:** [docs/MANUAL_QA_GUIDE.md](docs/MANUAL_QA_GUIDE.md)
* **Grand Finale Pitch Deck Outline:** [docs/PITCH_DECK_OUTLINE.md](docs/PITCH_DECK_OUTLINE.md)

---

## 1. The Problem & Solution in 30 Seconds

Commercial data feeds (export tariffs, corporate risk checks, legal/regulatory AI) force businesses and AI agents into slow manual onboarding, rigid monthly subscriptions, and static API keys that leak *who* is researching *what* to every data vendor.

**Veil402** replaces static API keys and subscriptions with a two-chain trust protocol:

1. **Midnight (Programmable Privacy Layer — `packages/midnight-privacy/contracts/privacy_app.compact`):** A buyer or AI agent proves locally (via Docker Proof Server) that they hold an active, non-revoked compliance credential meeting the endpoint's tier, jurisdiction, and daily rate limit — **without revealing corporate identity or linking queries across sessions**.
2. **Cardano (Settlement & Accountability Layer — `packages/cardano-settlement/aiken` + `x402`):** Every verified query settles per call over standard **`HTTP 402 Payment Required`**, backed by compiled **Aiken Plutus V3** validators (`sla_revenue_vault.ak` & `revenue_settlement.ak`) that lock provider **SLA collateral bonds** and enforce an automated **75% / 20% / 5%** revenue split between Dataset Owner, API Operator, and Protocol Treasury.
3. **Non-Technical Business UI (`apps/web`):** Everyday business users see plain-English reports (*"Eligibility verified · Identity hidden · Paid 2 tADA"*), while judges and engineers can open the **Verify On-Chain** slide-over sheet to inspect the raw `HTTP 402` challenge, Midnight ZK nullifier, Aiken split bar, and Preprod CExplorer link.

---

## 2. Adoption Brief *(30% Judging Criterion)*

### Who Uses It?
* **Buyers (Demand):** Sri Lankan & international SMEs, exporters, law/accounting firms, financial analysts, university researchers, and autonomous AI agents needing occasional, confidential access to commercial APIs and datasets.
* **Publishers (Supply):** Trade chambers, credit/risk bureaus, market-research houses, and specialized AI startups losing long-tail buyers to enterprise sales friction.

### Who Pays for It?
* **5% Automated Protocol Fee (Enforced in Aiken):** Every `x402` per-call payment splits deterministically on-chain (**75%** Dataset Owner · **20%** API Operator · **5%** Protocol Treasury). Utility is priced directly in ADA / Cardano stablecoins — **no speculative token required**.
* **Optional Managed Facilitator Tier:** High-volume publishers can pay a flat SaaS fee for hosted facilitator infrastructure and custom KYB issuer integrations.

### Why Is It Still Running in a Year?
* **Drop-In 3-Line Middleware:** Existing Express / Next.js APIs monetize with `veil402({ price, policy })` without rewriting backend business logic.
* **Compliance Tailwinds:** Tightening data protection rules (including **Sri Lanka PDPA Act No. 9 of 2022**) penalize vendors that over-collect buyer PII; zero-knowledge eligibility checks minimize vendor data liability while riding the open **`x402`** agent-commerce standard.

---

## 3. Hybrid Architecture (Cardano + Midnight)

```mermaid
sequenceDiagram
    participant U as "Business User / AI Agent"
    participant M as "Midnight Proof Server (Docker)"
    participant G as "Veil402 API Gateway"
    participant F as "Cardano x402 Facilitator"
    participant C as "Cardano Preprod (Aiken Vault)"

    U->>G: "1. Request gated dataset / API query"
    G-->>U: "2. HTTP 402 Payment Required (Price + Policy ID + Aiken Addr)"
    U->>M: "3. Generate Compact ZK Proof (Private Credential + Rate Slot)"
    M-->>U: "4. ZK Proof + Unlinkable Nullifier (0% identity leaked)"
    U->>U: "5. Sign deterministic eUTxO payment via Mesh x402 (Lace/Eternl)"
    U->>G: "6. Retry HTTP request (PAYMENT-SIGNATURE + X-MIDNIGHT-ZK-PROOF)"
    G->>G: "7. Verify Midnight ZK Proof & nullifier uniqueness"
    G->>F: "8. Validate & broadcast Cardano x402 tx"
    F->>C: "9. Submit signed tx to sla_revenue_vault.ak / revenue_settlement.ak"
    F-->>G: "10. Settlement verified (Tx Hash)"
    G-->>U: "11. HTTP 200 OK — Deliver report + Verify On-Chain trace"
```

### Privacy vs. Transparency Matrix

| Data Element | API Provider Sees? | Public Chain Sees? |
| :--- | :---: | :---: |
| Valid compliance tier, jurisdiction & rate-limit slot | **Yes (Proven)** | **Yes (Proof Valid)** |
| `x402` fee & 75/20/5 revenue split | **Yes** | **Yes (Aiken Tx)** |
| **Company name / individual identity** | **No** | **No** |
| **Cross-endpoint query history** | **No** | **No (Unlinkable nullifiers)** |

---

## 4. Monorepo Structure & Compiled Contracts

| Track | Folder | Package | Switchboard Flag |
| :--- | :--- | :--- | :--- |
| **Shared Spec & Mocks** | `packages/contracts-spec/` | `@zk-turnover/contracts-spec` | *(imported by all tracks)* |
| **API Gateway & AI Agent** | `packages/api-gateway/` | `@zk-turnover/api-gateway` | `GATEWAY_MODE=mock\|live` |
| **Midnight Privacy & ZK** | `packages/midnight-privacy/` | `@zk-turnover/midnight-privacy` | `MIDNIGHT_MODE=mock\|live` |
| **Cardano Aiken & `x402`** | `packages/cardano-settlement/` | `@zk-turnover/cardano-settlement` | `CARDANO_MODE=mock\|live` |
| **Web Portal & Docs** | `apps/web/` | `@zk-turnover/web` | `VITE_GATEWAY_MODE=mock\|live` |

### Compiled Cardano Plutus V3 Validators (`packages/cardano-settlement/aiken/plutus.json`)
* **`sla_revenue_vault.sla_revenue_vault.spend`:** `1372fdcb3c38258a1b1730c334ef39e50a795233bb261b9880aecb38`
* **`revenue_settlement.revenue_settlement.spend`:** `b89bbada524534668ff1f1985ae250695474224c4eee54404bf5b394`

---

## 5. Clean-Machine Setup & Running Locally

### Prerequisites
* **Node.js `>= 20`** and **npm `>= 10`** *(uses built-in `node:sqlite`, `node:test`, and `node:crypto`)*
* *(Optional, for live Midnight ZK proving)* **Docker Desktop**
* *(Optional, for live Cardano Preprod signing)* **Lace** (`lace.io`) or **Eternl** (`eternl.io`) browser extension switched to **Preprod Testnet**

### 1. Clone, Configure & Verify All Test Suites
```bash
git clone -b main https://github.com/CoinCeylon/zk-turnover.git
cd zk-turnover
cp .env.example .env
npm install

# Typecheck all 5 workspaces & run all unit + integration suites
npm run typecheck
npm run test:all
```

### 2. Run the Full Stack (API Gateway + Web Portal)

**Terminal 1 — API Gateway (`http://localhost:4000`):**
```bash
# PowerShell:
$env:GATEWAY_PORT="4000"; $env:MIDNIGHT_MODE="live"; $env:MIDNIGHT_ALLOW_LOCAL_FALLBACK="true"; $env:CARDANO_MODE="mock"; npm run build; node packages/api-gateway/dist/index.js

# Bash / macOS / Linux:
GATEWAY_PORT=4000 MIDNIGHT_MODE=live MIDNIGHT_ALLOW_LOCAL_FALLBACK=true CARDANO_MODE=mock npm run build && node packages/api-gateway/dist/index.js
```

**Terminal 2 — Web Portal (`http://localhost:3000`):**
```bash
# PowerShell:
$env:VITE_GATEWAY_MODE="live"; $env:VITE_GATEWAY_URL="http://localhost:4000"; npm run dev:web

# Bash / macOS / Linux:
VITE_GATEWAY_MODE=live VITE_GATEWAY_URL=http://localhost:4000 npm run dev:web
```

Open **`http://localhost:3000/`**:
* **Data Feeds:** Query *Sri Lanka Export & EU Tariff Intel*, *SME Counterparty Risk*, or *PDPA Legal AI* — click **Verify On-Chain ↗** on any report to inspect the `HTTP 402` challenge, Midnight nullifier, and Cardano 75/20/5 split.
* **AI Assistant:** Run autonomous multi-feed research within a configurable `tADA` session cap.
* **Publish API:** Lock an SLA bond, configure Midnight tier/region rules, and test your custom feed live.
* **Business Pass (Bottom-Left Sidebar):** Switch to *Academic Researcher* or *US Only* to test live Midnight policy rejections.

### 3. Run the Midnight Proof Server (Docker)
```bash
docker compose --profile midnight up -d
```

### 4. Run Cardano Aiken SLA Bond Wallet Demo (`packages/cardano-settlement/wallet-demo`)
```bash
cd packages/cardano-settlement/wallet-demo
npm install
npm test      # 35/35 offline Plutus V3 Scalus validator tests
npm run dev   # Opens Eternl Preprod SLA Bond Vault UI
```

---

## License

Open-sourced under the **Apache License 2.0** — see [LICENSE](LICENSE).
