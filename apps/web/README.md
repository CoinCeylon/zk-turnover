# Member 4 Track — Veil402 Frontend Web Portal (`@zk-turnover/web`)

Linear / Vercel minimalist obsidian web interface built with **Vite + React 19 + TypeScript + Tailwind CSS**.

## Views Implemented
- **Data Feeds:** Non-technical default view with category filters, interactive feed selection, dynamic query composer, and plain-English verified commercial reports (zero raw hashes exposed by default).
- **On-Chain & Privacy Verification Sheet:** Right slide-over inspector (`Verify On-Chain ↗` / `Advanced View`) displaying the 3-step protocol confirmation rail, Midnight ZK proof fields (`Corporate Identity Exposed: None (0%)`), Cardano Aiken 75/20/5 revenue split + Preprod CExplorer link, and copyable `HTTP 402` challenge JSON.
- **AI Assistant:** Autonomous research workspace with preset prompts, side-by-side sourced comparison, live Activity timeline, and Session Budget guardrail.
- **Publish API:** 4-column monochrome KPI strip, private Access Rules & 75/20/5 revenue split publisher form, active payout settlement, and 3-line drop-in middleware snippet.
- **History & Wallet/Pass Modal:** Local session audit log, CIP-30 **Lace** & **Eternl** connector with Preprod network guard, `⌘K` command menu, and Business Pass policy switcher for testing access rejections.

## Run Locally
```bash
# From repo root (defaults to VITE_GATEWAY_MODE=mock)
npm install
npm run build:spec
npm run dev:web
```

To connect to Member 1's live Gateway once ready:
```bash
VITE_GATEWAY_MODE=live VITE_GATEWAY_URL=http://localhost:4000 npm run dev:web
```
