use aiken/crypto.{blake2b_224}
use aiken/interval
use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, OutputReference}
use sla_revenue_vault
use veil402/types.{BondDatum, ClaimCompensation, TopUpBond, WithdrawBond}

const provider = blake2b_224("provider")

const attestor = blake2b_224("attestor")

const customer = blake2b_224("customer")

const sample_bond =
  BondDatum {
    provider,
    attestor,
    customer,
    bond_amount: 100_000_000,
    service_id: #"776561746865722d617069",
    compensation_amount: 10_000_000,
    dispute_deadline: 1_800_000_000_000,
  }

const zero_compensation_bond =
  BondDatum { ..sample_bond, compensation_amount: 0 }

const excessive_compensation_bond =
  BondDatum { ..sample_bond, compensation_amount: 110_000_000 }

const sample_ref =
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }

const second_ref =
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 1,
  }

const bond_input =
  Input {
    output_reference: sample_ref,
    output: Output {
      address: address.from_verification_key(provider),
      value: assets.from_lovelace(100_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }

const overfunded_bond_input =
  Input {
    output_reference: sample_ref,
    output: Output {
      address: address.from_verification_key(provider),
      value: assets.from_lovelace(120_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }

const second_bond_input =
  Input {
    output_reference: second_ref,
    output: Output {
      address: address.from_verification_key(provider),
      value: assets.from_lovelace(100_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }

const sample_transaction =
  transaction.Transaction {
    ..transaction.placeholder,
    inputs: [bond_input],
    extra_signatories: [provider],
    validity_range: interval.entirely_before(1_700_000_000_000),
  }

const provider_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(100_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const partial_provider_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(90_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const customer_compensation_output =
  Output {
    address: address.from_verification_key(customer),
    value: assets.from_lovelace(10_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const provider_remaining_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(90_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const second_customer_output =
  Output {
    address: address.from_verification_key(customer),
    value: assets.from_lovelace(10_000_000),
    datum: InlineDatum(second_ref),
    reference_script: None,
  }

const second_provider_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(90_000_000),
    datum: InlineDatum(second_ref),
    reference_script: None,
  }

const insufficient_compensation_output =
  Output {
    address: address.from_verification_key(customer),
    value: assets.from_lovelace(5_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const provider_full_bond_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(100_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const customer_excessive_output =
  Output {
    address: address.from_verification_key(customer),
    value: assets.from_lovelace(110_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const excessive_customer_output =
  Output {
    address: address.from_verification_key(customer),
    value: assets.from_lovelace(15_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const excessive_provider_output =
  Output {
    address: address.from_verification_key(provider),
    value: assets.from_lovelace(95_000_000),
    datum: InlineDatum(sample_ref),
    reference_script: None,
  }

const compensation_transaction =
  transaction.Transaction {
    ..sample_transaction,
    extra_signatories: [attestor],
    outputs: [customer_compensation_output, provider_remaining_output],
  }

const two_bond_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    inputs: [bond_input, second_bond_input],
    outputs: [
      customer_compensation_output, provider_remaining_output,
      second_customer_output, second_provider_output,
    ],
  }

const second_bond_reusing_first_outputs_transaction =
  transaction.Transaction {
    ..two_bond_compensation_transaction,
    outputs: [customer_compensation_output, provider_remaining_output],
  }

const compensation_without_provider_return_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [customer_compensation_output],
  }

const second_bond_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    inputs: [second_bond_input],
  }

const insufficient_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [insufficient_compensation_output],
  }

const unsigned_compensation_transaction =
  transaction.Transaction { ..compensation_transaction, extra_signatories: [] }

const late_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    validity_range: interval.entirely_after(1_900_000_000_000),
  }

const withdrawal_transaction =
  transaction.Transaction {
    ..transaction.placeholder,
    inputs: [bond_input],
    extra_signatories: [provider],
    validity_range: interval.entirely_after(1_900_000_000_000),
  }

const successful_withdrawal_transaction =
  transaction.Transaction {
    ..withdrawal_transaction,
    outputs: [provider_output],
  }

const partial_withdrawal_transaction =
  transaction.Transaction {
    ..withdrawal_transaction,
    outputs: [partial_provider_output],
  }

const wrong_tag_withdrawal_transaction =
  transaction.Transaction {
    ..withdrawal_transaction,
    inputs: [second_bond_input],
    outputs: [provider_output],
  }

const zero_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [provider_full_bond_output],
  }

const excessive_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [customer_excessive_output],
  }

const excessive_customer_payment_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [excessive_customer_output, provider_remaining_output],
  }

const excessive_provider_refund_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    outputs: [customer_compensation_output, excessive_provider_output],
  }

const overfunded_bond_transaction =
  transaction.Transaction {
    ..successful_withdrawal_transaction,
    inputs: [overfunded_bond_input],
  }

const overfunded_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    inputs: [overfunded_bond_input],
  }

const underfunded_bond_input =
  Input {
    output_reference: sample_ref,
    output: Output {
      address: address.from_verification_key(provider),
      value: assets.from_lovelace(50_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }

const underfunded_compensation_transaction =
  transaction.Transaction {
    ..compensation_transaction,
    inputs: [underfunded_bond_input],
  }

test provider_cannot_withdraw_before_deadline() {
  interval.is_entirely_after(
    interval.entirely_before(1_700_000_000_000),
    sample_bond.dispute_deadline,
  ) == False
}

test withdraw_before_deadline_fails() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    sample_transaction,
  ) == False
}

test provider_can_withdraw_full_bond_after_deadline() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    successful_withdrawal_transaction,
  ) == True
}

test provider_can_withdraw_to_any_output_after_deadline() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    partial_withdrawal_transaction,
  ) == True
}

test customer_can_claim_compensation() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    compensation_transaction,
  ) == True
}

test customer_cannot_claim_insufficient_compensation() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    insufficient_compensation_transaction,
  ) == False
}

test customer_cannot_claim_without_attestor() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    unsigned_compensation_transaction,
  ) == False
}

test customer_cannot_claim_after_deadline() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    late_compensation_transaction,
  ) == False
}

test customer_cannot_claim_from_underfunded_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    underfunded_compensation_transaction,
  ) == False
}

test second_bond_cannot_use_first_bonds_compensation() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    second_ref,
    second_bond_transaction,
  ) == False
}

test provider_withdrawal_needs_no_tagged_output() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    second_ref,
    wrong_tag_withdrawal_transaction,
  ) == True
}

test customer_cannot_claim_without_provider_remaining_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    compensation_without_provider_return_transaction,
  ) == False
}

test zero_compensation_is_rejected() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(zero_compensation_bond),
    ClaimCompensation,
    sample_ref,
    zero_compensation_transaction,
  ) == False
}

test compensation_cannot_exceed_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(excessive_compensation_bond),
    ClaimCompensation,
    sample_ref,
    excessive_compensation_transaction,
  ) == False
}

test customer_cannot_receive_more_than_configured_compensation() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    excessive_customer_payment_transaction,
  ) == False
}

test provider_cannot_receive_more_than_remaining_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    excessive_provider_refund_transaction,
  ) == False
}

test provider_can_recover_overfunded_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    overfunded_bond_transaction,
  ) == True
}

test customer_cannot_claim_from_overfunded_bond() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    overfunded_compensation_transaction,
  ) == False
}

test first_bond_can_claim_in_two_bond_transaction() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    two_bond_compensation_transaction,
  ) == True
}

test second_bond_can_claim_in_two_bond_transaction() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    second_ref,
    two_bond_compensation_transaction,
  ) == True
}

test second_bond_cannot_reuse_first_bonds_outputs() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    second_ref,
    second_bond_reusing_first_outputs_transaction,
  ) == False
}

test provider_can_recover_bond_with_invalid_terms() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(zero_compensation_bond),
    WithdrawBond,
    sample_ref,
    successful_withdrawal_transaction,
  ) == True
}

// -----------------------------------------------------------------------------
// WithdrawBond still needs the provider
// -----------------------------------------------------------------------------

test withdraw_after_deadline_needs_provider_signature() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    transaction.Transaction {
      ..successful_withdrawal_transaction,
      extra_signatories: [attestor],
    },
  ) == False
}

// -----------------------------------------------------------------------------
// ClaimCompensation can't move native tokens
// -----------------------------------------------------------------------------

const token_policy = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

const bond_input_with_token =
  Input {
    ..bond_input,
    output: Output {
      ..bond_input.output,
      value: assets.add(
        assets.from_lovelace(100_000_000),
        token_policy,
        "tok",
        1,
      ),
    },
  }

test claim_rejects_bond_carrying_tokens() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    ClaimCompensation,
    sample_ref,
    transaction.Transaction {
      ..compensation_transaction,
      inputs: [bond_input_with_token],
    },
  ) == False
}

test provider_can_recover_tokens_after_deadline() {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    WithdrawBond,
    sample_ref,
    transaction.Transaction {
      ..withdrawal_transaction,
      inputs: [bond_input_with_token],
    },
  ) == True
}

// -----------------------------------------------------------------------------
// TopUpBond
// -----------------------------------------------------------------------------

const topped_up_bond = BondDatum { ..sample_bond, bond_amount: 150_000_000 }

fn continuing_output(datum: BondDatum, lovelace: Int) -> Output {
  Output {
    address: bond_input.output.address,
    value: assets.from_lovelace(lovelace),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

const top_up_transaction =
  transaction.Transaction {
    ..sample_transaction,
    outputs: [continuing_output(topped_up_bond, 150_000_000)],
  }

fn top_up(tx: transaction.Transaction) -> Bool {
  sla_revenue_vault.sla_revenue_vault.spend(
    Some(sample_bond),
    TopUpBond,
    sample_ref,
    tx,
  )
}

test provider_can_top_up_bond() {
  top_up(top_up_transaction) == True
}

test top_up_needs_provider_signature() {
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      extra_signatories: [attestor],
    },
  ) == False
}

test top_up_fails_after_deadline() {
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      validity_range: interval.entirely_after(1_900_000_000_000),
    },
  ) == False
}

test top_up_cannot_decrease_bond() {
  let smaller = BondDatum { ..sample_bond, bond_amount: 90_000_000 }
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      outputs: [continuing_output(smaller, 90_000_000)],
    },
  ) == False
}

test top_up_cannot_change_terms() {
  let new_customer = BondDatum { ..topped_up_bond, customer: attestor }
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      outputs: [continuing_output(new_customer, 150_000_000)],
    },
  ) == False
}

test top_up_cannot_extend_deadline() {
  let later = BondDatum {
    ..topped_up_bond,
    dispute_deadline: 1_999_000_000_000,
  }
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      outputs: [continuing_output(later, 150_000_000)],
    },
  ) == False
}

test top_up_output_must_hold_new_amount() {
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      outputs: [continuing_output(topped_up_bond, 120_000_000)],
    },
  ) == False
}

test top_up_rejects_two_bonds_sharing_one_output() {
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      inputs: [bond_input, second_bond_input],
    },
  ) == False
}

test top_up_rescues_underfunded_bond() {
  // 50 ADA locked under a 100 ADA datum: unclaimable, but top-up fixes it.
  top_up(
    transaction.Transaction {
      ..top_up_transaction,
      inputs: [underfunded_bond_input],
    },
  ) == True
}
