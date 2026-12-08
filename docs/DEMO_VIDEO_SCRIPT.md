# Veil402 — Demo Video Script (Target: ~3m 20s)

> **UniHack 2026 Submission Requirement:** 2–4 minute video showing **working software** and explaining **who uses it**, **who pays for it**, and **where Cardano + Midnight add real value**.  
> **Recording Setup:** Run API Gateway (`port 4000`, `MIDNIGHT_MODE=live`) + Web Portal (`port 3000`, `VITE_GATEWAY_MODE=live`) at `1920×1080` (browser zoom `110%` for crisp text). Keep **Business Pass** set to *Licensed Business (LK + EU)*.

---

## Scene 1 — Hook & Real-World Problem (`0:00 – 0:35`)
**On Screen:** Start on **Veil402 → Data Feeds** (`http://localhost:3000/`). Slowly hover over the 3 feed cards (*Sri Lanka Export & EU Tariff Intelligence*, *SME Corporate Risk*, *PDPA Legal AI*).  
**Narration:**
> *"Imagine a Sri Lankan spice exporter or an AI research agent that needs just three lookups from an EU tariff feed or a corporate credit bureau. Today, they have to endure weeks of manual onboarding, pay 100,000-rupee monthly subscriptions, and send static API keys that reveal to every data vendor **exactly which supplier, competitor, or market they're investigating**.*
>
> *We built **Veil402** on **Cardano and Midnight** so businesses and AI agents can unlock verified commercial intelligence **per query**, with **zero subscriptions** and **zero identity leakage**."*

---

## Scene 2 — Plain-English Business Flow + Verify On-Chain (`0:35 – 1:40`)
**On Screen:**
1. Select **Sri Lanka Export & EU Tariff Intelligence (`2 tADA / query`)** (`Ceylon Cinnamon (HS 0906.11)` → `European Union`).
2. Click **Run Query · 2 tADA**. Let the 3-step plain-English progress bar complete.
3. Highlight the Verified Report (`0.0% GSP+`, `Low–Medium`, `18.4 hrs`, `$14.85 / kg`).
4. Click **Verify On-Chain ↗** to slide open the technical audit sheet. Point cursor to:
   - `1. HTTP 402 → 2. Midnight ZK ✓ → 3. Cardano Preprod ✓`
   - `Corporate Identity Exposed: None (0% — Shielded)`
   - `sla_revenue_vault.ak` **75% / 20% / 5%** split bar + **Open Preprod CExplorer ↗**
   - Raw `HTTP 402` JSON challenge.
5. Close the sheet (`×`).

**Narration:**
> *"Notice the default interface has zero crypto jargon — an export manager simply runs a lookup and sees their duty savings and port clearance times. But when a judge or auditor clicks **Verify On-Chain**, they see the full hybrid protocol:*
> - *The API responds with **HTTP 402 Payment Required**.*
> - ***Midnight** generates a zero-knowledge proof confirming our business holds a valid Tier 2 license for Sri Lanka and the EU, producing an unlinkable nullifier — **zero corporate identity exposed**.*
> - *And **Cardano Mesh x402** settles **2 tADA** directly into our **Aiken** smart contract, splitting revenue automatically: **75%** to the dataset owner, **20%** to the API operator, and **5%** to the protocol."*

---

## Scene 3 — Live Privacy Policy Rejection (`1:40 – 2:05`)
**On Screen:**
1. Click **Business Pass** (bottom-left sidebar) → select **Academic Researcher (LK)** (`Tier 1`) → close modal.
2. Click **Run Query · 2 tADA** on the Tier 2 export feed → show the clean inline policy rejection (`Access privately declined by endpoint policy`).
3. Switch **Business Pass** back to **Licensed Business (LK + EU)**.

**Narration:**
> *"This privacy gate isn't cosmetic. If we switch our local Midnight Business Pass to a Tier 1 Academic credential and try the Tier 2 export feed again, the Midnight circuit privately rejects the request before any data leaves — without the provider ever learning who asked."*

---

## Scene 4 — Autonomous AI Research Agent (`2:05 – 2:45`)
**On Screen:**
1. Click **AI Assistant** in the left sidebar.
2. Click **Ask** on `"Compare EU tariff rules and Sri Lanka PDPA obligations for Ceylon cinnamon exports"`.
3. Show the **Research Brief** (side-by-side EU Trade & Sri Lanka PDPA columns), right **Activity** timeline (`0.2s → 3.1s`), and **Session Budget** bar (`3.5 tADA / 10 tADA`).

**Narration:**
> *"In the **AI Assistant** tab, autonomous agents use the exact same protocol. Without a credit card or API key, the agent discovers two gated feeds, generates two unlinkable Midnight ZK proofs, pays 3.5 tADA over Cardano x402 within its session budget guardrail, and synthesizes an executive brief."*

---

## Scene 5 — Publish API, Sustainability & Wrap-Up (`2:45 – 3:20`)
**On Screen:**
1. Click **Publish API** in the left sidebar.
2. Highlight the **4-column stat strip** (`Buyer Identity Leaks: 0`), **Access Rules**, **3-line Drop-In Middleware**, and click **Lock Bond & Publish** → **Settle Split On-Chain**.
3. End on the clean **Veil402** workspace.

**Narration:**
> *"For data publishers, **Publish API** lets any existing REST API go live with three lines of middleware, backed by a **Cardano Aiken SLA bond** that protects buyers against downtime. Our business model requires no speculative token — just a **5% automated protocol fee** on verified queries, aligned with Sri Lanka's PDPA data-minimization standards.*
>
> *Veil402: real-world commercial data, settled on Cardano, shielded by Midnight. Thank you!"*

---

## Finale Day Backup Clip Note (Dec 17)
Also export a trimmed **90-second silent screen recording** of **Scenes 2 + 4** (`Data Feeds` → `Verify On-Chain` → `AI Assistant`) so you can narrate over it live on stage if auditorium Wi-Fi drops.
