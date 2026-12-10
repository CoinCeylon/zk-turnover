use aiken/collection/list
use cardano/address.{VerificationKey}
use cardano/assets.{lovelace_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use veil402/split.{revenue_split}
use veil402/types.{PaymentDatum, RevenueAction}

/// x402 revenue settlement: SettleRevenue (contracts-spec buildSettleSplitTx).
///
/// Each paid API call locks its price here with a PaymentDatum binding the
/// Midnight nullifier and policy id. Anyone may settle: the validator only
/// checks that the recipients are paid, so nobody needs to be trusted.
///
/// Settlement is batched: every payment from this script in the tx must name
/// the same three recipients, and their summed lovelace is split 75/20/5.
/// Batching matters because one 2 ADA call yields a 0.1 ADA protocol share,
/// which is below Cardano's minimum output. Payouts are checked with `>=`, so
/// a settler can also top up shares to meet the minimum.
validator revenue_settlement {
  spend(
    datum: Option<PaymentDatum>,
    _redeemer: RevenueAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect  
        Some(PaymentDatum { dataset_owner, api_operator, protocol_treasury, .. })
      = datum
    expect Some(own_input) = transaction.find_input(self.inputs, own_ref)
    let own_credential = own_input.output.address.payment_credential

    let total = list.foldl(
      self.inputs,
      0,
      fn(input: Input, sum) {
        if input.output.address.payment_credential == own_credential {
          expect InlineDatum(raw) = input.output.datum
          expect other: PaymentDatum = raw
          // Mixed recipient sets would let one payout count for two batches.
          expect and {
              other.dataset_owner == dataset_owner,
              other.api_operator == api_operator,
              other.protocol_treasury == protocol_treasury,
            }
          sum + lovelace_of(input.output.value)
        } else {
          sum
        }
      },
    )

    let shares = revenue_split(total)
    // Sum per distinct key, so overlapping roles (e.g. owner == operator)
    // can't be paid once and counted twice.
    let owed = fn(key) {
      if_eq(key, dataset_owner, shares.owner) + if_eq(
        key,
        api_operator,
        shares.operator,
      ) + if_eq(key, protocol_treasury, shares.protocol)
    }

    and {
      paid_to(self.outputs, dataset_owner) >= owed(dataset_owner),
      paid_to(self.outputs, api_operator) >= owed(api_operator),
      paid_to(self.outputs, protocol_treasury) >= owed(protocol_treasury),
    }
  }

  else(_) {
    fail
  }
}

fn if_eq(a: ByteArray, b: ByteArray, amount: Int) -> Int {
  if a == b {
    amount
  } else {
    0
  }
}

/// Lovelace to any address whose payment key is `key` (base or enterprise,
/// so it shows up in normal wallets). Only datum-free outputs count, which
/// keeps them disjoint from the bond vault's tagged payouts.
fn paid_to(outputs: List<Output>, key: ByteArray) -> Int {
  list.foldl(
    outputs,
    0,
    fn(output, total) {
      if output.address.payment_credential == VerificationKey(key) && output.datum == NoDatum {
        total + lovelace_of(output.value)
      } else {
        total
      }
    },
  )
}
