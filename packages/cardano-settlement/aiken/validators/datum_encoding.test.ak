// Cross-checks the on-chain encoding against the frontend.
// The expected bytes below are produced by wallet-demo/src/datum.js
// (see wallet-demo/test/frontend.test.mjs, which asserts the same hex).
// If either side changes its encoding, one of the two tests fails.
use aiken/cbor
use cardano/transaction.{OutputReference}
use veil402/types.{BondDatum}

test bond_datum_encoding_matches_frontend() {
  let datum: Data = BondDatum {
    provider: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    attestor: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    customer: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    service_id: #"776561746865722d617069",
    bond_amount: 100_000_000,
    compensation_amount: 10_000_000,
    dispute_deadline: 4_102_444_800_000,
  }
  cbor.serialise(datum) == #"d8799f581caaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa581cbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb581ccccccccccccccccccccccccccccccccccccccccccccccccccccccccc4b776561746865722d6170691a05f5e1001a009896801b000003bb2cc3d800ff"
}

test output_reference_encoding_matches_frontend() {
  let datum: Data = OutputReference {
    transaction_id: #"1111111111111111111111111111111111111111111111111111111111111111",
    output_index: 2,
  }
  cbor.serialise(datum) == #"d8799f5820111111111111111111111111111111111111111111111111111111111111111102ff"
}
