//! Property tests on the cap. Each case is a random run of payments separated by random gaps.

use super::setup::{Setup, NOW, USDC};
use crate::{
    window::{record, spent},
    AgentPolicyError as E, BUCKET_SECS, WINDOW_SECS,
};
use proptest::prelude::*;
use soroban_sdk::{Env, Vec};
use std::vec::Vec as StdVec;

/// (seconds since the previous payment, amount)
fn payments(max_amount: i128) -> impl Strategy<Value = StdVec<(u64, i128)>> {
    let gap = prop_oneof![
        3 => 0..600u64,
        3 => 0..(3 * BUCKET_SECS),
        1 => (WINDOW_SECS - 5)..(WINDOW_SECS + BUCKET_SECS + 5),
    ];
    prop::collection::vec((gap, 1..=max_amount), 1..80)
}

/// Largest total in any 24 hour interval, computed the slow and obvious way.
fn worst_24h(accepted: &[(u64, i128)]) -> i128 {
    let total_from = |start: u64| -> i128 {
        let in_interval = |t: u64| t >= start && t < start + WINDOW_SECS;
        accepted
            .iter()
            .filter(|(t, _)| in_interval(*t))
            .map(|(_, amount)| amount)
            .sum()
    };
    accepted
        .iter()
        .map(|(t, _)| total_from(*t))
        .max()
        .unwrap_or(0)
}

fn config(cases: u32) -> ProptestConfig {
    ProptestConfig {
        cases,
        failure_persistence: None,
        ..Default::default()
    }
}

proptest! {
    #![proptest_config(config(400))]

    #[test]
    fn no_24h_interval_exceeds_the_cap(
        start in 0..WINDOW_SECS, run in payments(400), cap in 1..1_000i128,
    ) {
        let env = Env::default();
        env.cost_estimate().budget().reset_unlimited();
        let (mut buckets, mut now) = (Vec::new(&env), NOW + start);
        let mut accepted = StdVec::new();
        for (gap, amount) in run {
            now += gap;
            if let Some(next) = record(&buckets, now, amount, cap) {
                buckets = next;
                accepted.push((now, amount));
            }
            prop_assert!(buckets.len() as u64 <= WINDOW_SECS / BUCKET_SECS + 1);
        }
        prop_assert!(worst_24h(&accepted) <= cap);
    }

    /// The other direction: the window may be up to one hour too strict, never more.
    #[test]
    fn refusals_are_justified_by_the_last_25_hours(
        start in 0..WINDOW_SECS, run in payments(400), cap in 1..1_000i128,
    ) {
        let env = Env::default();
        env.cost_estimate().budget().reset_unlimited();
        let (mut buckets, mut now) = (Vec::new(&env), NOW + start);
        let mut accepted: StdVec<(u64, i128)> = StdVec::new();
        for (gap, amount) in run {
            now += gap;
            if let Some(next) = record(&buckets, now, amount, cap) {
                buckets = next;
                accepted.push((now, amount));
            } else {
                let recent: i128 = accepted
                    .iter()
                    .filter(|(t, _)| t + WINDOW_SECS + BUCKET_SECS > now)
                    .map(|(_, amount)| amount)
                    .sum();
                prop_assert!(recent + amount > cap);
            }
        }
    }

    #[test]
    fn extreme_amounts_never_overflow(
        amounts in prop::collection::vec(1..=i128::MAX, 1..20),
    ) {
        let env = Env::default();
        let mut buckets = Vec::new(&env);
        for amount in amounts {
            if let Some(next) = record(&buckets, NOW, amount, i128::MAX) {
                buckets = next;
            }
            prop_assert!(spent(&buckets, NOW) > 0);
        }
    }
}

proptest! {
    #![proptest_config(config(48))]

    /// Same property through the contract's public interface and storage.
    #[test]
    fn contract_holds_the_cap(run in payments(USDC * 6 / 10)) {
        let s = Setup::new();
        s.env.cost_estimate().budget().reset_unlimited();
        let mut accepted = StdVec::new();
        for (gap, amount) in run {
            s.advance(gap);
            match s.pay(&s.payee, amount) {
                Ok(()) => accepted.push((s.env.ledger().timestamp(), amount)),
                Err(code) => prop_assert!(
                    code == E::DailyCapExceeded as u32
                        || code == E::AgentExpired as u32
                        || (code == E::PerTxMaxExceeded as u32 && amount > USDC / 2)
                ),
            }
        }
        prop_assert!(worst_24h(&accepted) <= USDC);
    }
}
