use aiken/crypto.{VerificationKeyHash}

// -----------------------------------------------------------------------------
// SLA bond vault (validators/sla_revenue_vault.ak)
// -----------------------------------------------------------------------------

/// Provider collateral backing an endpoint's SLA.
/// Field order is frozen: wallet-demo/src/datum.js and
/// validators/datum_encoding.test.ak depend on this exact encoding.
pub type BondDatum {
  BondDatum {
    provider: VerificationKeyHash,
    attestor: VerificationKeyHash,
    customer: VerificationKeyHash,
    service_id: ByteArray,
    bond_amount: Int,
    compensation_amount: Int,
    dispute_deadline: Int,
  }
}

/// Constructor order is frozen (WithdrawBond = 0, ClaimCompensation = 1);
/// new actions are only ever appended.
///
/// Mapping to the contracts-spec names:
///   PostOrTopUpBond -> pay to the script (post) / TopUpBond (top up)
///   ClaimSlaRefund  -> ClaimCompensation
pub type BondAction {
  WithdrawBond
  ClaimCompensation
  TopUpBond
}

// -----------------------------------------------------------------------------
// x402 revenue settlement (validators/revenue_settlement.ak)
// -----------------------------------------------------------------------------

/// Locked by every x402 payment. The payer is deliberately NOT recorded, so
/// queries stay unlinkable (Midnight privacy guarantee); only the ZK
/// nullifier and the policy it was proven against are bound on-chain.
pub type PaymentDatum {
  PaymentDatum {
    endpoint_id: ByteArray,
    dataset_owner: VerificationKeyHash,
    api_operator: VerificationKeyHash,
    protocol_treasury: VerificationKeyHash,
    nullifier_hash: ByteArray,
    policy_id: ByteArray,
  }
}

pub type RevenueAction {
  SettleRevenue
}
