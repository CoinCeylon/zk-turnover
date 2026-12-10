# Veil402 – SLA Revenue Vault

A Cardano smart-contract application for **Service Level Agreement (SLA) bonds**.
A service provider locks ADA as a bond at a Plutus V3 validator. Before a dispute
deadline, a trusted **attestor** can award a fixed compensation to the **customer**.
After the deadline, the **provider** can withdraw the full bond. The Aiken
validator enforces these rules on-chain.

Network: **Cardano Preprod testnet** only.

---

## Architecture

```
 Eternl wallet (CIP-30) ──signs──┐
                                 │
 Browser app (Vite + Mesh SDK) ──┼── builds tx, evaluates validator locally (Scalus)
   │  reads plutus.json          │
   │                             └── submits via Eternl ──► Cardano Preprod
   │
   └── /koios proxy (Vite dev/preview server) ──► Koios Preprod API (reads chain state)
```

| Participant | Role | On-chain check |
|---|---|---|
| Provider | Locks the bond; withdraws it after the deadline | Signs `WithdrawBond` |
| Attestor | Confirms an SLA failure | Signs `ClaimCompensation` |
| Customer | Receives compensation | Receives payout output |

### The validator (`validators/sla_revenue_vault.ak`)

Datum (`lib/veil402/types.ak`), Constr 0 with fields in this order:

| # | Field | Type | Notes |
|---|---|---|---|
| 1 | `provider` | VerificationKeyHash (28 bytes) | |
| 2 | `attestor` | VerificationKeyHash | |
| 3 | `customer` | VerificationKeyHash | |
| 4 | `service_id` | ByteArray | UTF-8 text, e.g. `weather-api`. Informational only (not checked by the validator) |
| 5 | `bond_amount` | Int (lovelace) | UTxO must hold exactly this |
| 6 | `compensation_amount` | Int (lovelace) | `0 < compensation ≤ bond` |
| 7 | `dispute_deadline` | Int (POSIX **milliseconds**) | |

Redeemers: `WithdrawBond` (Constr 0), `ClaimCompensation` (Constr 1).

| Action | Signer | Validity range | Required outputs |
|---|---|---|---|
| WithdrawBond | provider | entirely **after** deadline | full bond → provider |
| ClaimCompensation | attestor | entirely **before** deadline | compensation → customer, remainder → provider |

**Payout output format (important).** Each payout output must:
- go to the **enterprise address** of the key hash (`address.from_verification_key`: payment key only, no staking part, `addr_test1v…`), **not** the person's usual base address (`addr_test1q…`);
- carry an **inline datum equal to the spent bond's `OutputReference`** (`Constr 0 [tx_hash, output_index]`). This ties each payout to exactly one bond and prevents one payout being counted for two bonds ("double satisfaction");
- contain the **exact** lovelace amount (the validator uses `==`).

Compiled validator: `sla_revenue_vault.sla_revenue_vault.spend`, Plutus V3
- Script hash: `1372fdcb3c38258a1b1730c334ef39e50a795233bb261b9880aecb38`
- Compiled revenue validator: `revenue_settlement.revenue_settlement.spend` (`b89bbada524534668ff1f1985ae250695474224c4eee54404bf5b394`)

The frontend recomputes both from `plutus.json` at startup and refuses to work if they don't match.

---

## Technology stack

- **Aiken** v1.1.24, stdlib v4.0.0, Plutus V3
- **Vite** 8.4, vanilla HTML/CSS/JavaScript
- **Mesh SDK** 1.9.2 (`@meshsdk/core`): transaction building, local script evaluation, Koios provider
- **Eternl** wallet via CIP-30
- **Koios** Preprod API (no API key required)

## Project structure

```
veil402/
├── validators/
│   ├── sla_revenue_vault.ak        # the SLA bond validator
│   ├── sla_revenue_vault.test.ak   # 22 validator unit tests
│   ├── datum_encoding.test.ak      # 2 tests: datum CBOR matches the frontend
│   ├── bond.ak                     # empty (unused)
│   └── placeholder.ak              # Aiken template (unused, never selected)
├── lib/veil402/types.ak            # BondDatum, BondAction
├── plutus.json                     # compiled blueprint (aiken build)
├── getScriptAddress.mjs            # prints script hash/address (Node)
└── wallet-demo/                    # frontend
    ├── index.html
    ├── vite.config.js              # Node polyfills + /koios proxy
    ├── .env.example
    ├── src/
    │   ├── main.js                 # UI wiring
    │   ├── config.js               # network, validator title, expected hash
    │   ├── validator.js            # load + verify validator from plutus.json
    │   ├── wallet.js               # Eternl connection, collateral
    │   ├── address.js              # address → key hash, enterprise addresses
    │   ├── datum.js                # BondDatum encode/decode/validate, redeemers
    │   ├── chain.js                # Koios reads, slot/time helpers, confirmation polling
    │   ├── transactions.js         # create / withdraw / claim transactions
    │   └── style.css
    └── test/
        ├── frontend.test.mjs              # 23 unit tests
        └── transactions.offline.test.mjs  # 12 tests against the real validator
```

---

## Installation

Prerequisites: [Node.js](https://nodejs.org) 20+, [Aiken](https://aiken-lang.org/installation-instructions) v1.1.24, the [Eternl](https://eternl.io) browser extension.

```sh
cd wallet-demo
npm install
```

## Smart contract

```sh
aiken build      # compiles validators → plutus.json
aiken check      # runs the 24 Aiken tests
```

If you change the validator, run `aiken build`, then update `EXPECTED_SCRIPT_HASH`
in `wallet-demo/src/config.js` (`node getScriptAddress.mjs` prints the new hash).
The script address changes too, and bonds at the old address are not shown.

## Frontend

```sh
cd wallet-demo
npm run dev      # http://localhost:5173
npm test         # 35 frontend tests (no wallet or network needed)
npm run build    # production build into dist/
npm run preview  # serve the build (keeps the /koios proxy)
```

> The app reads the chain through the `/koios` proxy built into the Vite dev and
> preview servers, because Koios does not send the CORS headers browsers need on
> POST requests. Serving `dist/` from a plain static host would need an equivalent proxy.

### Environment variables

Copy `wallet-demo/.env.example` to `wallet-demo/.env`:

| Variable | Required | Purpose |
|---|---|---|
| `KOIOS_TOKEN` | No | Koios token for higher rate limits. Used only by the proxy, never bundled into browser code |

### Eternl and Preprod setup

1. Install Eternl. Create or restore a wallet, then switch the network to **Preprod** (Settings → Network).
2. Get test ADA from the [Cardano testnet faucet](https://docs.cardano.org/cardano-testnets/tools/faucet) (choose Preprod).
3. Set **collateral** in Eternl (Settings → Collateral, about 5 ADA). Withdraw and claim transactions run a script and need it.
4. For a full demo you need **two or three wallets/accounts** (provider, attestor, customer). The customer must be a different wallet from the provider (otherwise the claim can never pass the validator). The attestor may be the same as the provider for testing.

---

## Workflows

Each transaction shows its progress: **Built → Signed → Submitted → Confirmed → Verified**.
"Submitted" only means the network accepted it. "Confirmed" means it is in a block.
"Verified" means the app re-read the contract state and checked the result.

### Create a bond (provider)
1. Connect Eternl. The connected wallet is the provider.
2. Enter the attestor and customer addresses, service ID, bond, compensation and deadline.
3. The form checks: valid Preprod key addresses, `0 < compensation ≤ bond`,
   compensation ≥ 2 ADA, remainder 0 or ≥ 2 ADA (Cardano minimum output),
   deadline ≥ 5 minutes ahead, customer ≠ provider.
4. **Create bond** builds a transaction paying the bond to the script address with the
   `BondDatum` as inline datum. Eternl asks you to sign. After confirmation the app reads
   the UTxO back from the chain and checks the datum field by field.

### Withdraw (provider, after the deadline)
Spends the bond with `WithdrawBond`, pays the full bond to the provider's enterprise
address with the `OutputReference` datum, and sets the validity range to start after the
deadline. The provider's key is added as a required signer.

### Claim compensation (attestor, before the deadline)
Spends the bond with `ClaimCompensation`, pays the compensation to the customer and the
remainder (if any) to the provider, both with the `OutputReference` datum. The validity
range ends at or before the deadline. The attestor's key is added as a required signer.

Before any of these is sent to Eternl, Mesh **evaluates the real validator locally**.
A transaction the validator would reject is never offered for signing, so your collateral is not put at risk.

---

## Testing results

All results below were actually executed (Dec 1, 2026).

| Suite | Command | Result |
|---|---|---|
| Aiken validator tests | `aiken check` | **24/24 pass** (22 validator + 2 encoding) |
| Aiken build | `aiken build` | OK, hash unchanged |
| Frontend unit tests | `npm test` | **35/35 pass** |
| Frontend build | `npm run build` | OK |

The 12 offline transaction tests build real transactions with the app's code and run the
**compiled validator** locally on a simulated chain. They confirm:
- ✔ withdraw after the deadline is accepted; before the deadline, partial refunds, and the wrong signer are rejected;
- ✔ claim before the deadline is accepted (with and without a provider refund); after the deadline, a missing attestor signature, and wrong payout amounts are rejected;
- ✔ the datum and `OutputReference` CBOR are byte-identical between Aiken and the frontend.

**Not yet executed on Preprod** (needs Eternl with test ADA). These are the live
scenarios still to run: connect wallet, create a bond, verify the bond UTxO, withdraw
after the deadline, claim before the deadline, and confirm a spent bond cannot be spent
again (it disappears from the contract; the app re-reads the bond before every spend).

## Known limitations

- **Payouts go to enterprise addresses** (`addr_test1v…`). The funds belong to the same key, but some wallets don't show enterprise-address balances by default.
- **CIP-30 can't tell Preprod from Preview** (both are network id 0). The app looks up one of the wallet's UTxOs on Preprod and warns if it isn't found. An empty wallet can't be checked.
- **Anyone can create a UTxO at the script address with any datum.** The app decodes and validates every datum and marks malformed ones as invalid.
- `service_id` is stored but not checked on-chain.
- If the attestor never acts, compensation is simply not paid. After the deadline only the provider can withdraw.
- The `/koios` proxy exists only in the Vite dev/preview servers.
- `aiken fmt --check` (run by CI) currently fails on the existing `.ak` files. Running `aiken fmt` fixes it; this was verified not to change the script hash.
