use aiken/crypto.{blake2b_224}
use aiken/interval
use cardano/address.{Address, Inline, VerificationKey}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use revenue_settlement
use veil402/types.{PaymentDatum, SettleRevenue}

const script_hash = blake2b_224("revenue_settlement")

const owner = blake2b_224("dataset_owner")

const operator = blake2b_224("api_operator")

const treasury = blake2b_224("protocol_treasury")

const settler = blake2b_224("anyone")

const payment =
  PaymentDatum {
    endpoint_id: "export-compliance-lk",
    dataset_owner: owner,
    api_operator: operator,
    protocol_treasury: treasury,
    nullifier_hash: #"01010101010101010101010101010101",
    policy_id: "pol-export-tier2-lk-eu-uk",
  }

fn ref(i: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: i,
  }
}

fn payment_input(i: Int, datum: PaymentDatum, lovelace: Int) -> Input {
  Input {
    output_reference: ref(i),
    output: Output {
      address: address.from_script(script_hash),
      value: assets.from_lovelace(lovelace),
      datum: InlineDatum(datum),
      reference_script: None,
    },
  }
}

fn pay(key: ByteArray, lovelace: Int) -> Output {
  Output {
    address: address.from_verification_key(key),
    value: assets.from_lovelace(lovelace),
    datum: NoDatum,
    reference_script: None,
  }
}

fn tx(inputs: List<Input>, outputs: List<Output>) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs,
    outputs,
    validity_range: interval.everything,
  }
}

fn settle(datum: PaymentDatum, i: Int, t: Transaction) -> Bool {
  revenue_settlement.revenue_settlement.spend(
    Some(datum),
    SettleRevenue,
    ref(i),
    t,
  )
}

// 10 x 2 ADA calls = 20 ADA  ->  15 / 4 / 1 ADA
const ten_calls =
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    |> list_map(
        fn(i) {
          payment_input(
            i,
            PaymentDatum { ..payment, nullifier_hash: #"aa" },
            2_000_000,
          )
        },
      )

fn list_map(xs: List<Int>, f: fn(Int) -> Input) -> List<Input> {
  when xs is {
    [] -> []
    [x, ..rest] -> [f(x), ..list_map(rest, f)]
  }
}

const exact_payouts =
  [pay(owner, 15_000_000), pay(operator, 4_000_000), pay(treasury, 1_000_000)]

test settles_batch_with_exact_75_20_5_split() {
  settle(payment, 0, tx(ten_calls, exact_payouts))
}

test every_input_in_batch_validates() {
  settle(payment, 9, tx(ten_calls, exact_payouts))
}

test anyone_can_settle_without_signatures() {
  let settler_input = Input {
    output_reference: ref(99),
    output: pay(settler, 5_000_000),
  }
  settle(
    payment,
    0,
    tx(
      ten_calls |> append(settler_input),
      [pay(settler, 4_800_000), ..exact_payouts],
    ),
  )
}

fn append(xs: List<Input>, x: Input) -> List<Input> {
  when xs is {
    [] -> [x]
    [y, ..rest] -> [y, ..append(rest, x)]
  }
}

test underpaying_owner_fails() {
  !settle(
    payment,
    0,
    tx(
      ten_calls,
      [
        pay(owner, 14_999_999),
        pay(operator, 4_000_001),
        pay(treasury, 1_000_000),
      ],
    ),
  )
}

test underpaying_operator_fails() {
  !settle(
    payment,
    0,
    tx(
      ten_calls,
      [
        pay(owner, 15_000_000),
        pay(operator, 3_999_999),
        pay(treasury, 1_000_001),
      ],
    ),
  )
}

test underpaying_treasury_fails() {
  !settle(
    payment,
    0,
    tx(
      ten_calls,
      [pay(owner, 15_000_001), pay(operator, 4_000_000), pay(treasury, 999_999)],
    ),
  )
}

test single_small_call_settles_when_settler_tops_up_min_ada() {
  // One 2 ADA call: 1.5 / 0.4 / 0.1 ADA owed; settler rounds shares up to
  // satisfy Cardano's minimum output.
  settle(
    payment,
    0,
    tx(
      [payment_input(0, payment, 2_000_000)],
      [
        pay(owner, 1_500_000),
        pay(operator, 1_000_000),
        pay(treasury, 1_000_000),
      ],
    ),
  )
}

test tagged_outputs_do_not_count_as_revenue() {
  let tagged = Output { ..pay(owner, 15_000_000), datum: InlineDatum(ref(0)) }
  !settle(
    payment,
    0,
    tx(ten_calls, [tagged, pay(operator, 4_000_000), pay(treasury, 1_000_000)]),
  )
}

test base_address_with_stake_key_counts() {
  let base = Output {
    ..pay(owner, 15_000_000),
    address: Address {
      payment_credential: VerificationKey(owner),
      stake_credential: Some(Inline(VerificationKey(settler))),
    },
  }
  settle(
    payment,
    0,
    tx(ten_calls, [base, pay(operator, 4_000_000), pay(treasury, 1_000_000)]),
  )
}

test batch_with_mixed_recipients_is_rejected() fail {
  let other = PaymentDatum { ..payment, api_operator: settler }
  settle(
    payment,
    0,
    tx(
      [
        payment_input(0, payment, 10_000_000),
        payment_input(1, other, 10_000_000),
      ],
      [
        pay(owner, 15_000_000),
        pay(operator, 2_000_000),
        pay(settler, 2_000_000),
        pay(treasury, 1_000_000),
      ],
    ),
  )
}

test overlapping_roles_must_be_paid_in_full() {
  // owner == operator: that key is owed 75% + 20% = 19 ADA, not just 15.
  let merged = PaymentDatum { ..payment, api_operator: owner }
  let inputs = [0, 1]
    |> list_map(fn(i) { payment_input(i, merged, 10_000_000) })
  and {
    !settle(
      merged,
      0,
      tx(inputs, [pay(owner, 15_000_000), pay(treasury, 1_000_000)]),
    ),
    settle(
      merged,
      0,
      tx(inputs, [pay(owner, 19_000_000), pay(treasury, 1_000_000)]),
    ),
  }
}

test payment_without_datum_cannot_be_settled() fail {
  revenue_settlement.revenue_settlement.spend(
    None,
    SettleRevenue,
    ref(0),
    tx(ten_calls, exact_payouts),
  )
}
