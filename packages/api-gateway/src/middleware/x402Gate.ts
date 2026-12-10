import type { NextFunction, Request, Response } from "express";
import {
  HTTP_HEADERS,
  calculateRevenueSplit,
  getCurrentEpochDay,
  hexToUtf8,
  lovelaceToAdaString,
  type AdvancedVerificationTrace,
  type CardanoAdapter,
  type DatasetEndpoint,
  type Http402ChallengePayload,
  type MidnightAdapter,
  type QuerySuccessResponse,
  type ZkAccessProofPayload,
} from "@zk-turnover/contracts-spec";
import type { DeliveryReceipt, Ed25519ReceiptSigner } from "../crypto/receiptSigner.js";
import type { SqliteGatewayStore } from "../store/gatewayStore.js";

export interface X402GateDependencies {
  midnight: MidnightAdapter;
  cardano: CardanoAdapter;
  store: SqliteGatewayStore;
  receiptSigner: Ed25519ReceiptSigner;
  buildPayload?: (endpointId: string, params: Record<string, string>) => Record<string, unknown>;
}

export interface VerifiedGateContext {
  endpoint: DatasetEndpoint;
  proof: ZkAccessProofPayload;
  challenge: Http402ChallengePayload;
  responsePayload: QuerySuccessResponse;
  receipt: DeliveryReceipt;
}

export type EndpointResolver =
  | DatasetEndpoint
  | ((req: Request) => DatasetEndpoint | undefined);

function readHeader(req: Request, name: string): string | undefined {
  const value = req.header(name);
  return value ? value.trim() : undefined;
}

function isFullZkProofPayload(candidate: unknown): candidate is ZkAccessProofPayload {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate as Record<string, unknown>;
  return (
    typeof obj["proofHex"] === "string" &&
    obj["proofHex"].length > 0 &&
    typeof obj["nullifierHash"] === "string" &&
    obj["nullifierHash"].length > 0 &&
    typeof obj["policyId"] === "string" &&
    obj["policyId"].length > 0 &&
    typeof obj["endpointId"] === "string" &&
    typeof obj["epoch"] === "number" &&
    typeof obj["issuerMerkleRoot"] === "string"
  );
}

export async function parseZkProofHeaders(
  req: Request,
  endpoint: DatasetEndpoint,
  midnight: MidnightAdapter,
): Promise<ZkAccessProofPayload | null> {
  const rawProof = readHeader(req, HTTP_HEADERS.MIDNIGHT_ZK_PROOF);
  if (!rawProof) return null;

  const tryParseFull = (text: string): ZkAccessProofPayload | null => {
    try {
      const parsed: unknown = JSON.parse(text);
      return isFullZkProofPayload(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  if (rawProof.startsWith("{")) {
    const direct = tryParseFull(rawProof);
    if (direct) return direct;
  }

  let decodedHexText: string | null = null;
  if (/^[0-9a-fA-F]+$/.test(rawProof) && rawProof.length % 2 === 0) {
    try {
      decodedHexText = hexToUtf8(rawProof);
      const fromHex = tryParseFull(decodedHexText);
      if (fromHex) return fromHex;
    } catch {
      decodedHexText = null;
    }
  }

  try {
    const decodedBase64 = Buffer.from(rawProof, "base64").toString("utf8");
    if (decodedBase64.startsWith("{")) {
      const fromBase64 = tryParseFull(decodedBase64);
      if (fromBase64) return fromBase64;
    }
  } catch {
  }

  const nullifierHeader = readHeader(req, HTTP_HEADERS.MIDNIGHT_NULLIFIER);
  const policyHeader = readHeader(req, HTTP_HEADERS.MIDNIGHT_POLICY_ID) ?? endpoint.policy.policyId;

  if (/^[0-9a-fA-F]+$/.test(rawProof) && nullifierHeader) {
    let envelopeEpoch = getCurrentEpochDay();
    let envelopeRoot: string | undefined;

    if (decodedHexText && decodedHexText.startsWith("{")) {
      try {
        const envelope = JSON.parse(decodedHexText) as Record<string, unknown>;
        if (typeof envelope["epoch"] === "number") {
          envelopeEpoch = envelope["epoch"];
        }
        if (typeof envelope["issuerMerkleRoot"] === "string") {
          envelopeRoot = envelope["issuerMerkleRoot"];
        }
      } catch {
      }
    }

    const issuerMerkleRoot = envelopeRoot ?? (await midnight.getIssuerMerkleRoot());
    return {
      proofHex: rawProof,
      nullifierHash: nullifierHeader,
      policyId: policyHeader,
      endpointId: endpoint.endpointId,
      epoch: envelopeEpoch,
      issuerMerkleRoot,
      mode: midnight.mode,
      generatedAt: new Date().toISOString(),
    };
  }

  throw new Error(`Malformed ${HTTP_HEADERS.MIDNIGHT_ZK_PROOF} header`);
}

export async function buildHttp402Challenge(
  endpoint: DatasetEndpoint,
  midnight: MidnightAdapter,
): Promise<Http402ChallengePayload> {
  const issuerMerkleRoot = await midnight.getIssuerMerkleRoot();
  const currentEpoch = getCurrentEpochDay();
  return {
    status: 402,
    error: "PAYMENT_AND_ZK_PROOF_REQUIRED",
    message: `Provide a Midnight ZK proof for policy ${endpoint.policy.policyId} and Cardano x402 payment of ${lovelaceToAdaString(endpoint.priceLovelace)}.`,
    payment: {
      scheme: "cardano-eutxo-x402",
      network: "cardano-preprod",
      asset: endpoint.assetUnit,
      amountLovelace: endpoint.priceLovelace,
      payToAddress: endpoint.cardanoVaultScriptAddress,
      endpointId: endpoint.endpointId,
      splitBps: endpoint.splitBps,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    },
    privacy: {
      network: "midnight-testnet",
      policy: endpoint.policy,
      currentEpoch,
      issuerMerkleRoot,
    },
  };
}

interface MockCardanoPrecheckError {
  error: "PAYMENT_REJECTED" | "PROOF_PAYMENT_LINKAGE_MISMATCH";
  message: string;
}

function precheckMockCardanoEnvelope(
  signedTxCbor: string,
  proof: ZkAccessProofPayload,
  endpoint: DatasetEndpoint,
): MockCardanoPrecheckError | null {
  let envelope: Record<string, unknown>;
  try {
    envelope = JSON.parse(hexToUtf8(signedTxCbor)) as Record<string, unknown>;
  } catch {
    return { error: "PAYMENT_REJECTED", message: "Invalid signed Cardano CBOR payload" };
  }

  if (envelope["kind"] !== "x402-payment") {
    return {
      error: "PAYMENT_REJECTED",
      message: `Unexpected transaction kind: ${String(envelope["kind"])}`,
    };
  }
  if (!envelope["signedBy"] || typeof envelope["signedBy"] !== "string") {
    return { error: "PAYMENT_REJECTED", message: "Transaction is unsigned" };
  }
  if (envelope["nullifierHash"] !== proof.nullifierHash) {
    return {
      error: "PROOF_PAYMENT_LINKAGE_MISMATCH",
      message: `PROOF_PAYMENT_LINKAGE_MISMATCH: Cardano metadata nullifier (${String(envelope["nullifierHash"])}) !== Midnight nullifier (${proof.nullifierHash})`,
    };
  }
  if (envelope["policyId"] !== endpoint.policy.policyId) {
    return {
      error: "PROOF_PAYMENT_LINKAGE_MISMATCH",
      message: `PROOF_PAYMENT_LINKAGE_MISMATCH: Cardano metadata policyId (${String(envelope["policyId"])}) !== expected (${endpoint.policy.policyId})`,
    };
  }
  if (envelope["toScriptAddress"] !== endpoint.cardanoVaultScriptAddress) {
    return {
      error: "PAYMENT_REJECTED",
      message: "Output script address does not match Aiken SLA revenue vault",
    };
  }
  const amountRaw = typeof envelope["amountLovelace"] === "string" ? envelope["amountLovelace"] : "0";
  if (BigInt(amountRaw) < BigInt(endpoint.priceLovelace)) {
    return {
      error: "PAYMENT_REJECTED",
      message: `Insufficient x402 payment: received ${amountRaw} lovelace, expected >= ${endpoint.priceLovelace}`,
    };
  }
  return null;
}

export function createVeil402GateMiddleware(deps: X402GateDependencies) {
  return function veil402Gate(resolveEndpoint: EndpointResolver) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const endpoint =
        typeof resolveEndpoint === "function" ? resolveEndpoint(req) : resolveEndpoint;
      if (!endpoint) {
        res.status(404).json({ error: "ENDPOINT_NOT_FOUND" });
        return;
      }

      res.setHeader(
        "Access-Control-Expose-Headers",
        `${HTTP_HEADERS.PAYMENT_REQUIRED}, ${HTTP_HEADERS.RECEIPT_TX_HASH}, x-veil402-receipt`,
      );

      const signedTxCbor = readHeader(req, HTTP_HEADERS.PAYMENT_SIGNATURE);
      const rawZkHeader = readHeader(req, HTTP_HEADERS.MIDNIGHT_ZK_PROOF);

      if (!signedTxCbor || !rawZkHeader) {
        const challenge = await buildHttp402Challenge(endpoint, deps.midnight);
        res.setHeader(
          HTTP_HEADERS.PAYMENT_REQUIRED,
          Buffer.from(JSON.stringify(challenge), "utf8").toString("base64"),
        );
        res.status(402).json(challenge);
        return;
      }

      let proof: ZkAccessProofPayload | null;
      try {
        proof = await parseZkProofHeaders(req, endpoint, deps.midnight);
      } catch (err) {
        res.status(400).json({
          error: "INVALID_ZK_PROOF_FORMAT",
          message: err instanceof Error ? err.message : "Malformed ZK proof header",
        });
        return;
      }

      if (!proof) {
        res.status(402).json(await buildHttp402Challenge(endpoint, deps.midnight));
        return;
      }

      if (proof.endpointId !== endpoint.endpointId) {
        res.status(403).json({
          error: "ZK_PROOF_REJECTED",
          message: `Endpoint mismatch: expected ${endpoint.endpointId}, received ${proof.endpointId}`,
          nullifierHash: proof.nullifierHash,
        });
        return;
      }

      if (deps.store.hasNullifier(proof.nullifierHash)) {
        res.status(403).json({
          error: "NULLIFIER_REPLAY",
          message: `Nullifier ${proof.nullifierHash} has already been redeemed`,
          nullifierHash: proof.nullifierHash,
        });
        return;
      }

      if (deps.cardano.mode === "mock") {
        const precheckErr = precheckMockCardanoEnvelope(signedTxCbor, proof, endpoint);
        if (precheckErr) {
          res.status(402).json({
            error: precheckErr.error,
            message: precheckErr.message,
          });
          return;
        }
      }

      const reserved = deps.store.tryReserveNullifier(
        proof.nullifierHash,
        endpoint.endpointId,
        endpoint.policy.policyId,
        deps.midnight.mode,
      );
      if (!reserved) {
        res.status(403).json({
          error: "NULLIFIER_REPLAY",
          message: `Nullifier ${proof.nullifierHash} is already redeemed or in flight`,
        });
        return;
      }

      let cardanoSettled = false;
      try {
        const currentEpoch = getCurrentEpochDay();
        if (Math.abs(proof.epoch - currentEpoch) > 1) {
          deps.store.releaseNullifier(proof.nullifierHash);
          res.status(403).json({
            error: "ZK_PROOF_REJECTED",
            message: `Stale proof epoch ${proof.epoch} (expected ${currentEpoch})`,
            nullifierHash: proof.nullifierHash,
          });
          return;
        }

        const zkResult = await deps.midnight.verifyAccessProof(
          proof,
          endpoint.policy.policyId,
          currentEpoch,
        );
        if (!zkResult.valid) {
          deps.store.releaseNullifier(proof.nullifierHash);
          res.status(403).json({
            error: "ZK_PROOF_REJECTED",
            message: zkResult.reason ?? "Midnight ZK proof verification failed",
            nullifierHash: proof.nullifierHash,
          });
          return;
        }

        const settlement = await deps.cardano.verifyAndSubmitX402Tx({
          signedTxCbor,
          expectedLovelace: endpoint.priceLovelace,
          expectedScriptAddress: endpoint.cardanoVaultScriptAddress,
          endpointId: endpoint.endpointId,
          splitBps: endpoint.splitBps,
        });

        if (!settlement.valid) {
          deps.store.releaseNullifier(proof.nullifierHash);
          res.status(402).json({
            error: "PAYMENT_REJECTED",
            message: settlement.reason ?? "Cardano x402 payment rejected",
          });
          return;
        }

        cardanoSettled = true;
        deps.store.finalizeNullifier(proof.nullifierHash, settlement.txHash);

        const rawBody = (req.body ?? {}) as Record<string, unknown>;
        const nestedParams =
          rawBody["params"] && typeof rawBody["params"] === "object"
            ? (rawBody["params"] as Record<string, unknown>)
            : rawBody;
        const stringParams: Record<string, string> = {};
        for (const [k, v] of Object.entries(nestedParams)) {
          if (typeof v === "string") {
            stringParams[k] = v;
          }
        }

        const data = deps.buildPayload
          ? deps.buildPayload(endpoint.endpointId, stringParams)
          : { endpointId: endpoint.endpointId, params: stringParams };

        const challenge = await buildHttp402Challenge(endpoint, deps.midnight);
        const advancedTrace: AdvancedVerificationTrace = {
          http402Challenge: challenge,
          midnightProof: {
            policyId: proof.policyId,
            nullifierHash: proof.nullifierHash,
            issuerMerkleRoot: proof.issuerMerkleRoot,
            proofPreview: `${proof.proofHex.slice(0, 32)}...`,
            identityExposed: false,
            mode: deps.midnight.mode,
          },
          cardanoSettlement: {
            txHash: settlement.txHash,
            explorerUrl: settlement.explorerUrl,
            confirmationStatus: settlement.confirmationStatus,
            split:
              settlement.split ??
              calculateRevenueSplit(endpoint.priceLovelace, endpoint.splitBps),
            vaultScriptAddress: endpoint.cardanoVaultScriptAddress,
            mode: deps.cardano.mode,
          },
        };

        const responsePayload: QuerySuccessResponse = {
          status: 200,
          endpointId: endpoint.endpointId,
          summaryBadge: `Eligibility verified · Identity hidden · Paid ${lovelaceToAdaString(endpoint.priceLovelace)}`,
          data,
          advancedTrace,
        };

        const receipt = deps.receiptSigner.sign({
          endpointId: endpoint.endpointId,
          nullifierHash: proof.nullifierHash,
          cardanoTxHash: settlement.txHash,
          responseBody: responsePayload,
        });

        deps.store.saveReceipt({
          nullifierHash: proof.nullifierHash,
          endpointId: endpoint.endpointId,
          cardanoTxHash: settlement.txHash,
          explorerUrl: settlement.explorerUrl,
          lovelace: endpoint.priceLovelace,
          receipt,
          trace: advancedTrace,
          createdAt: receipt.timestamp,
        });

        res.setHeader(HTTP_HEADERS.RECEIPT_TX_HASH, settlement.txHash);
        res.setHeader(
          "x-veil402-receipt",
          Buffer.from(JSON.stringify(receipt), "utf8").toString("base64"),
        );

        (res.locals as { veil402?: VerifiedGateContext }).veil402 = {
          endpoint,
          proof,
          challenge,
          responsePayload,
          receipt,
        };
        next();
      } catch (err) {
        if (!cardanoSettled) {
          deps.store.releaseNullifier(proof.nullifierHash);
        }
        res.status(500).json({
          error: "GATEWAY_VERIFICATION_ERROR",
          message: err instanceof Error ? err.message : "Unexpected verification error",
        });
      }
    };
  };
}
