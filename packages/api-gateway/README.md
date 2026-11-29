# Veil402 API Gateway & AI Agent (`@zk-turnover/api-gateway`)

Express gateway implementing the `x402` + Midnight ZK gating middleware, SQLite nullifier replay protection, Ed25519 delivery receipts, provider SLA registration/settlement routes, and the autonomous AI research agent.

## Endpoints

| Method & Path | Description |
| :--- | :--- |
| `GET /` | Status page (HTML) or endpoint summary (JSON) |
| `GET /api/health` | Service health, active adapter modes, nullifier count, Ed25519 receipt public key |
| `GET /api/catalog` | Returns `DatasetEndpoint[]` |
| `GET /api/catalog/:endpointId` | Returns a single `DatasetEndpoint` |
| `POST /api/x402/prepare` | Prepares Cardano `x402` tx CBOR and Midnight ZK proof headers |
| `POST /api/query/:endpointId` | Protected by `createVeil402GateMiddleware`: returns `402` when unpaid, or `200` with verified data + trace |
| `POST /api/agent/research` | Executes autonomous `HTTP 402 -> ZK Proof -> Cardano x402` research within `maxBudgetLovelace` |
| `POST /api/agent/research/stream` | SSE stream (`text/event-stream`) of agent step events |
| `POST /api/provider/endpoints` | Registers a custom gated endpoint and posts an SLA bond |
| `GET /api/provider/bonds` | Lists `SlaBondStatus[]` across all endpoints |
| `POST /api/provider/settle/:endpointId` | Triggers revenue split settlement |
| `POST /api/provider/refund/:endpointId` | Triggers an SLA breach refund tx |
| `GET /api/receipts` | Lists recent delivery receipts and verification traces |
| `GET /api/receipts/:nullifierHash` | Returns a receipt record and signature validity |
| `POST /api/receipts/:nullifierHash/verify` | Verifies the Ed25519 delivery receipt signature |

## Development & Verification

```bash
npm run build:spec
npm --workspace=@zk-turnover/api-gateway run build
npm run test:gateway
npm run dev:gateway
```

Smoke check against a running gateway instance:

```bash
npm --workspace=@zk-turnover/api-gateway run smoke
```

## Adapters & Configuration

By default (`MIDNIGHT_MODE=mock`, `CARDANO_MODE=mock`), the gateway uses `MockMidnightAdapter` and `MockCardanoAdapter` from `@zk-turnover/contracts-spec` with SQLite persistence via `node:sqlite`. Pass live adapters into `resolveGatewayAdapters(process.env, { midnight, cardano })` (or `createGatewayApp({ adapters })`) and set `MIDNIGHT_MODE=live` / `CARDANO_MODE=live` in `.env` when switching to live chains.

Set `AI_AGENT_API_KEY` (`AIza...` for Gemini or `sk-...` for OpenAI) to synthesize agent answers via an LLM; when unset, deterministic markdown synthesis is used.
