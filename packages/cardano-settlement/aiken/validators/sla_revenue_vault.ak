use aiken/collection/list
use aiken/interval
use cardano/address.{Address}
use cardano/assets.{lovelace_of, without_lovelace}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use veil402/types.{
  BondAction, BondDatum, ClaimCompensation, TopUpBond, WithdrawBond,
}

/// SLA bond vault.
///
/// - WithdrawBond      provider reclaims the whole UTxO after the dispute window.
/// - ClaimCompensation attestor confirms an SLA breach before the deadline:
///                     customer gets `compensation_amount`, provider the rest.
///                     (contracts-spec: ClaimSlaRefund)
/// - TopUpBond         provider adds collateral before the deadline.
///                     (contracts-spec: PostOrTopUpBond; posting itself is a
///                     plain payment to the script address)
validator sla_revenue_vault {
  spend(
    datum: Option<BondDatum>,
    redeemer: BondAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(bond) = datum
    expect Some(own_input) = transaction.find_input(self.inputs, own_ref)
    let locked = own_input.output.value

    when redeemer is {
      // After the deadline nobody else has a claim on the bond, so the
      // provider's signature is enough. Deliberately no output or funding
      // checks: a mis-funded or token-carrying UTxO is always recoverable.
      WithdrawBond -> and {
          list.has(self.extra_signatories, bond.provider),
          interval.is_entirely_after(self.validity_range, bond.dispute_deadline),
        }

      ClaimCompensation -> {
        let remaining_bond = bond.bond_amount - bond.compensation_amount
        and {
          list.has(self.extra_signatories, bond.attestor),
          interval.is_entirely_before(
            self.validity_range,
            bond.dispute_deadline,
          ),
          valid_terms(bond),
          lovelace_of(locked) == bond.bond_amount,
          // Only ADA may leave through a claim; anything else stays
          // recoverable by the provider via WithdrawBond.
          without_lovelace(locked) == assets.zero,
          paid_to(self.outputs, bond.customer, own_ref) == bond.compensation_amount,
          paid_to(self.outputs, bond.provider, own_ref) == remaining_bond,
        }
      }

      TopUpBond -> {
        let own_address = own_input.output.address
        expect [continuing] = list.filter(
          self.outputs,
          fn(o) { o.address == own_address },
        )
        expect InlineDatum(raw) = continuing.datum
        expect new_bond: BondDatum = raw
        let added = new_bond.bond_amount - bond.bond_amount
        and {
          list.has(self.extra_signatories, bond.provider),
          interval.is_entirely_before(
            self.validity_range,
            bond.dispute_deadline,
          ),
          // One bond per top-up tx, so two bonds can't share one output.
          count_inputs_at(self.inputs, own_address) == 1,
          added > 0,
          // Only the amount changes; all other terms are preserved.
          new_bond == BondDatum { ..bond, bond_amount: new_bond.bond_amount },
          valid_terms(new_bond),
          lovelace_of(continuing.value) == new_bond.bond_amount,
          without_lovelace(continuing.value) == assets.zero,
        }
      }
    }
  }

  else(_) {
    fail
  }
}

fn valid_terms(bond: BondDatum) -> Bool {
  bond.compensation_amount > 0 && bond.compensation_amount <= bond.bond_amount
}

/// Lovelace sent to `key`'s enterprise address in outputs tagged with
/// `own_ref`. The tag stops one output paying for two bonds
/// (double satisfaction).
fn paid_to(
  outputs: List<Output>,
  key: ByteArray,
  own_ref: OutputReference,
) -> Int {
  let target = address.from_verification_key(key)
  list.foldl(
    outputs,
    0,
    fn(output, total) {
      when output.datum is {
        InlineDatum(tag) ->
          if tag is OutputReference {
            if output.address == target && tag == own_ref {
              total + lovelace_of(output.value)
            } else {
              total
            }
          } else {
            total
          }
        _ -> total
      }
    },
  )
}

fn count_inputs_at(inputs: List<transaction.Input>, at: Address) -> Int {
  list.count(inputs, fn(i) { i.output.address == at })
}
