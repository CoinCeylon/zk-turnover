import {
  JURISDICTION_FLAGS,
  LICENSE_TIERS,
  getCurrentEpochDay,
  sha256Hex,
  type ComplianceCredential,
  type EndpointPolicy,
  type MidnightAdapter,
  type ZkAccessProofPayload,
} from "@zk-turnover/contracts-spec";

export type BusinessPassPresetId = "licensed-sme" | "academic-researcher" | "us-only";

export class GatewayCredentialManager {
  private readonly credentials = new Map<BusinessPassPresetId, ComplianceCredential>();
  private readonly callCounters = new Map<string, number>();

  async getCredential(
    midnight: MidnightAdapter,
    presetId: BusinessPassPresetId = "licensed-sme",
  ): Promise<ComplianceCredential> {
    const cached = this.credentials.get(presetId);
    if (cached && !cached.revoked) {
      return cached;
    }

    const expiryEpoch = getCurrentEpochDay() + 365;

    if (presetId === "academic-researcher") {
      const issued = await midnight.issueDemoCredential({
        orgDisplayName: "University of Moratuwa Research Lab",
        licenseTier: LICENSE_TIERS.ACADEMIC_RESEARCHER,
        jurisdictionMask: JURISDICTION_FLAGS.LK,
        expiryEpoch,
      });
      this.credentials.set(presetId, issued.credential);
      return issued.credential;
    }

    if (presetId === "us-only") {
      const issued = await midnight.issueDemoCredential({
        orgDisplayName: "North America Commodities Desk",
        licenseTier: LICENSE_TIERS.ENTERPRISE_REGULATED,
        jurisdictionMask: JURISDICTION_FLAGS.US,
        expiryEpoch,
      });
      this.credentials.set(presetId, issued.credential);
      return issued.credential;
    }

    const issued = await midnight.issueDemoCredential({
      orgDisplayName: "Ceylon Trade Analytics (Pvt) Ltd",
      licenseTier: LICENSE_TIERS.LICENSED_SME,
      jurisdictionMask: JURISDICTION_FLAGS.LK | JURISDICTION_FLAGS.EU,
      expiryEpoch,
      orgSecret: sha256Hex(`veil402-gateway-sme:${Date.now()}:${Math.random()}`),
    });
    this.credentials.set(presetId, issued.credential);
    return issued.credential;
  }

  async generateProofForEndpoint(params: {
    midnight: MidnightAdapter;
    endpointId: string;
    policy: EndpointPolicy;
    presetId?: BusinessPassPresetId;
    epoch?: number;
  }): Promise<ZkAccessProofPayload> {
    const presetId = params.presetId ?? "licensed-sme";
    const credential = await this.getCredential(params.midnight, presetId);
    const epoch = params.epoch ?? getCurrentEpochDay();
    const counterKey = `${credential.credentialId}:${params.endpointId}:${epoch}`;
    const callIndex = this.callCounters.get(counterKey) ?? 0;

    const proof = await params.midnight.generateAccessProof({
      credential,
      endpointId: params.endpointId,
      policy: params.policy,
      currentEpoch: epoch,
      callIndex,
    });

    this.callCounters.set(counterKey, callIndex + 1);
    return proof;
  }
}
