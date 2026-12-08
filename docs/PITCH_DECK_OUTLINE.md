# Veil402 — Grand Finale Pitch Deck Outline (10 Slides · 4–6 Minutes)

> **Event:** UniHack 2026 Grand Finale · **Date:** 17 Dec 2026, 9:00 AM · **Venue:** FCT Auditorium, University of Kelaniya  
> **Visual Theme:** Linear / Vercel Monochrome Obsidian (`#09090B` background, `#FAFAFA` text, `#10B981` verified emerald accents, zero clutter).  
> **Rubric Alignment:** **30%** Viability & Adoption · **25%** Technical Execution · **25%** Pitch & Demo · **20%** Innovation

---

## Slide-by-Slide Structure

| Slide | Time | Title & Visual | Key Message (Spoken + On-Slide) |
| :---: | :---: | :--- | :--- |
| **1** | `0:20` | **Veil402** *(Title Slide)* | *Private Pay-Per-Query Commercial Data & AI Marketplace.* Built exclusively on **Cardano + Midnight**. |
| **2** | `0:35` | **The Problem: Data Access Leaks Intent** | Sri Lankan exporters & AI agents face: (1) 100k+ LKR/mo subscriptions for 3 lookups, (2) static API keys leaking *who* is researching *what*, (3) zero SLA recourse. |
| **3** | `0:30` | **The Solution: Zero-Subscription `HTTP 402` + ZK** | Replace API keys & monthly seats with **Midnight ZK eligibility proofs** + **Cardano `x402` per-call settlement**. |
| **4** | `0:40` | **Why Both Chains? (Hybrid Architecture)** | **Midnight (`privacy_app.compact`)** hides corporate identity & enforces rate limits via unlinkable nullifiers. **Cardano (`x402` + Aiken Plutus V3)** settles micropayments, locks SLA bonds, and splits revenue **75% / 20% / 5%**. |
| **5** | `1:30` | **Live Testnet Demo** *(90s backup video ready)* | 1. **Data Feeds:** Run *SL Export Tariff* (`2 tADA`) — plain-English report, zero crypto jargon.<br>2. **Verify On-Chain:** Open slide-over sheet (`0% Identity Exposed`, Aiken `75/20/5` split, Preprod CExplorer).<br>3. **AI Assistant:** Autonomous `x402` research within session cap. |
| **6** | `0:30` | **Privacy & Security Guarantees** | Compact privacy matrix + live **Business Pass** policy enforcement (wrong tier/region rejected privately; nullifier replay blocked). |
| **7** | `0:35` | **Viability & Adoption: Who Uses & Pays?** *(30%)* | **Users:** SMEs, exporters, legal/risk analysts, AI agents + niche data publishers.<br>**Revenue:** **5% automated Aiken settlement fee** on every query (no speculative token) + optional Enterprise Facilitator SaaS. |
| **8** | `0:30` | **1-Year Sustainability & Go-To-Market** | **3-line drop-in middleware** (`veil402({ price, policy })`), Sri Lanka **PDPA Act No. 9 of 2022** data-minimization fit, pilot with 2–3 local B2B data consortiums + **Project Catalyst** mainnet path. |
| **9** | `0:20` | **Technical Execution & Open Source** | Apache 2.0 monorepo, unit-tested Compact + Aiken Plutus V3 + `contracts-spec` (`56/56` tests), Dockerized Proof Server, CIP-30 **Lace & Eternl** Preprod support. |
| **10** | `0:15` | **Thank You & Q&A** | GitHub (`CoinCeylon/zk-turnover`) · Preprod CExplorer links · Team roles ready for panel Q&A. |

---

## Finale Day Checklist (Dec 17)
- [ ] Pre-fund **Lace** and **Eternl** Preprod accounts the night before.
- [ ] Keep a confirmed **Preprod CExplorer** transaction tab open in the browser.
- [ ] Have the **90-second offline demo video** queued in case auditorium Wi-Fi drops.
- [ ] Every teammate knows how to explain their track: Gateway (`M1`), Compact ZK (`M2`), Aiken eUTxO (`M3`), Frontend & Business Model (`M4`).
