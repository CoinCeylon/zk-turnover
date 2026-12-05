//// 75% / 20% / 5% revenue split.
//// Bit-for-bit parity with `calculateRevenueSplit` in
//// packages/contracts-spec/src/env.ts: operator and protocol shares are
//// floored, and the 1-2 lovelace remainder goes to the dataset owner.

use aiken/collection/list

pub const owner_bps = 7_500

pub const operator_bps = 2_000

pub const protocol_bps = 500

pub const total_bps = 10_000

pub type RevenueSplit {
  owner: Int,
  operator: Int,
  protocol: Int,
}

pub fn revenue_split(total: Int) -> RevenueSplit {
  let operator = total * operator_bps / total_bps
  let protocol = total * protocol_bps / total_bps
  RevenueSplit { owner: total - operator - protocol, operator, protocol }
}

test bps_sum_to_one_hundred_percent() {
  owner_bps + operator_bps + protocol_bps == total_bps
}

test split_of_two_ada() {
  revenue_split(2_000_000) == RevenueSplit {
    owner: 1_500_000,
    operator: 400_000,
    protocol: 100_000,
  }
}

test remainder_goes_to_owner() {
  // 7 * 2000 / 10000 = 1, 7 * 500 / 10000 = 0  ->  owner keeps 6
  revenue_split(7) == RevenueSplit { owner: 6, operator: 1, protocol: 0 }
}

test split_never_loses_lovelace() {
  [0, 1, 3, 7, 19, 1_999_999, 2_000_000, 20_000_001, 123_456_789_011]
    |> list.all(
        fn(total) {
          let s = revenue_split(total)
          s.owner + s.operator + s.protocol == total
        },
      )
}
