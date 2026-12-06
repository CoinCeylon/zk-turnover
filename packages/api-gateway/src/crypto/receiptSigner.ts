import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from "node:crypto";

export interface DeliveryReceipt {
  endpointId: string;
  nullifierHash: string;
  cardanoTxHash: string;
  responseSha256: string;
  timestamp: number;
  gatewaySig: string;
  gatewayPublicKeyPem: string;
}

export interface UnsignedReceiptInput {
  endpointId: string;
  nullifierHash: string;
  cardanoTxHash: string;
  responseBody: unknown;
  timestamp?: number;
}

function buildCanonicalMessage(
  endpointId: string,
  nullifierHash: string,
  cardanoTxHash: string,
  responseSha256: string,
  timestamp: number,
): Buffer {
  return Buffer.from(
    `${endpointId}|${nullifierHash}|${cardanoTxHash}|${responseSha256}|${timestamp}`,
    "utf8",
  );
}

export class Ed25519ReceiptSigner {
  private readonly privateKey: KeyObject;
  public readonly publicKeyPem: string;

  constructor(privateKeyPem?: string) {
    if (privateKeyPem && privateKeyPem.trim().length > 0) {
      this.privateKey = createPrivateKey(privateKeyPem.replace(/\\n/g, "\n"));
      this.publicKeyPem = createPublicKey(this.privateKey)
        .export({ type: "spki", format: "pem" })
        .toString();
    } else {
      const pair = generateKeyPairSync("ed25519");
      this.privateKey = pair.privateKey;
      this.publicKeyPem = pair.publicKey
        .export({ type: "spki", format: "pem" })
        .toString();
    }
  }

  sign(input: UnsignedReceiptInput): DeliveryReceipt {
    const timestamp = input.timestamp ?? Date.now();
    const responseSha256 = createHash("sha256")
      .update(JSON.stringify(input.responseBody ?? null), "utf8")
      .digest("hex");

    const msg = buildCanonicalMessage(
      input.endpointId,
      input.nullifierHash,
      input.cardanoTxHash,
      responseSha256,
      timestamp,
    );
    const sig = cryptoSign(null, msg, this.privateKey).toString("base64");

    return {
      endpointId: input.endpointId,
      nullifierHash: input.nullifierHash,
      cardanoTxHash: input.cardanoTxHash,
      responseSha256,
      timestamp,
      gatewaySig: sig,
      gatewayPublicKeyPem: this.publicKeyPem,
    };
  }
}

export function verifyDeliveryReceipt(receipt: DeliveryReceipt): boolean {
  try {
    const publicKey = createPublicKey(receipt.gatewayPublicKeyPem);
    const msg = buildCanonicalMessage(
      receipt.endpointId,
      receipt.nullifierHash,
      receipt.cardanoTxHash,
      receipt.responseSha256,
      receipt.timestamp,
    );
    return cryptoVerify(null, msg, publicKey, Buffer.from(receipt.gatewaySig, "base64"));
  } catch {
    return false;
  }
}
