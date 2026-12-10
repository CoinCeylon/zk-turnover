import { buildDemoEndpointPayload } from "@zk-turnover/contracts-spec";

interface CommodityTariffProfile {
  commodity: string;
  preferentialTariffRate: string;
  eudrComplianceRisk: string;
  avgColomboPortClearanceHours: number;
  priceIndexUsdPerKg: number;
  recommendedAction: string;
}

const COMMODITY_PROFILES: readonly { match: RegExp; profile: CommodityTariffProfile }[] = [
  {
    match: /tea/i,
    profile: {
      commodity: "Pure Ceylon Black Tea (HS 0902.40)",
      preferentialTariffRate: "0.0% (GSP+ / UK DCTS Eligible)",
      eudrComplianceRisk: "Low (Certified Estate Registry)",
      avgColomboPortClearanceHours: 16.2,
      priceIndexUsdPerKg: 6.45,
      recommendedAction:
        "Attach Sri Lanka Tea Board Lion Logo origin certificate and electronic phytosanitary clearance.",
    },
  },
  {
    match: /apparel|garment|textile/i,
    profile: {
      commodity: "Sri Lankan Apparel (HS 6109.10)",
      preferentialTariffRate: "0.0% (GSP+ Double Transformation Met)",
      eudrComplianceRisk: "Not Applicable (Non-EUDR HS Chapter)",
      avgColomboPortClearanceHours: 14.8,
      priceIndexUsdPerKg: 21.3,
      recommendedAction:
        "Attach BOI fabric origin declaration and EU REX registered exporter statement.",
    },
  },
  {
    match: /coconut/i,
    profile: {
      commodity: "Organic Virgin Coconut Oil (HS 1513.19)",
      preferentialTariffRate: "0.0% (GSP+ Preferential)",
      eudrComplianceRisk: "Low (Smallholder Co-op Verified)",
      avgColomboPortClearanceHours: 19.1,
      priceIndexUsdPerKg: 4.9,
      recommendedAction:
        "Submit EU TRACES organic Certificate of Inspection (COI) prior to vessel arrival.",
    },
  },
  {
    match: /cinnamon|spice/i,
    profile: {
      commodity: "Ceylon Cinnamon (HS 0906.11)",
      preferentialTariffRate: "0.0% (GSP+ Eligible)",
      eudrComplianceRisk: "Low-Medium (Plot Geolocation Required)",
      avgColomboPortClearanceHours: 18.4,
      priceIndexUsdPerKg: 14.85,
      recommendedAction:
        "Attach plot-level geolocation attestation and phytosanitary certificate prior to vessel cut-off.",
    },
  },
];

const ENTITY_PROFILES: Record<
  string,
  {
    entityCode: string;
    legalName: string;
    riskTier: string;
    sanctionsAndPepMatch: boolean;
    medianInvoiceSettlementDays: number;
    activeCourtDisputes: number;
    recommendedCreditLimitLkr: string;
  }
> = {
  "serendib spices ltd": {
    entityCode: "PV-64219-LK",
    legalName: "Serendib Spices Ltd",
    riskTier: "A (Strong Counterparty Profile)",
    sanctionsAndPepMatch: false,
    medianInvoiceSettlementDays: 24,
    activeCourtDisputes: 0,
    recommendedCreditLimitLkr: "18,000,000",
  },
  "pv-88421-lk": {
    entityCode: "PV-88421-LK",
    legalName: "Lanka Spice & Botanicals (Pvt) Ltd",
    riskTier: "A- (Low Counterparty Risk)",
    sanctionsAndPepMatch: false,
    medianInvoiceSettlementDays: 29,
    activeCourtDisputes: 0,
    recommendedCreditLimitLkr: "12,500,000",
  },
};

export function buildEnrichedEndpointPayload(
  endpointId: string,
  params: Record<string, string>,
): Record<string, unknown> {
  const now = new Date().toISOString();

  if (endpointId === "lk-export-tariff-intel") {
    const rawCommodity = params["commodity"] ?? "Ceylon Cinnamon (HS 0906.11)";
    const destination = (params["destination"] ?? "EU").toUpperCase();
    const matched =
      COMMODITY_PROFILES.find((entry) => entry.match.test(rawCommodity))?.profile ??
      COMMODITY_PROFILES[COMMODITY_PROFILES.length - 1]!.profile;

    return {
      ...matched,
      destination,
      updatedAt: now,
    };
  }

  if (endpointId === "sme-credit-risk-snapshot") {
    const rawEntity = (params["entityCode"] ?? "PV-88421-LK").trim();
    const matched = ENTITY_PROFILES[rawEntity.toLowerCase()];
    if (matched) {
      return {
        ...matched,
        jurisdiction: params["jurisdiction"] ?? "LK",
        updatedAt: now,
      };
    }

    return {
      entityCode: rawEntity,
      legalName: rawEntity,
      jurisdiction: params["jurisdiction"] ?? "LK",
      riskTier: "A- (Low Counterparty Risk)",
      sanctionsAndPepMatch: false,
      medianInvoiceSettlementDays: 29,
      activeCourtDisputes: 0,
      recommendedCreditLimitLkr: "12,500,000",
      updatedAt: now,
    };
  }

  if (endpointId === "licensed-legal-ai-brief") {
    const topic = params["topic"] ?? "PDPA cross-border B2B data transfer requirements";
    return {
      topic,
      applicableStatute: "Sri Lanka Personal Data Protection Act No. 9 of 2022 (Part III)",
      executiveSummary:
        "Controllers transferring personal data outside Sri Lanka must verify adequacy decisions or binding safeguards. Replacing raw identity API keys with zero-knowledge eligibility proofs minimizes personal-data processing exposure.",
      complianceChecklist: [
        "Avoid collecting raw NIC or personal emails where eligibility proofs suffice",
        "Maintain audit-ready selective-disclosure logs for Data Protection Authority review",
        "Verify processor SLA and breach notification timelines",
      ],
      updatedAt: now,
    };
  }

  return buildDemoEndpointPayload(endpointId, params);
}
