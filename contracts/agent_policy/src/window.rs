//! Rolling 24 hour spend window.
//!
//! A fixed daily window lets an agent spend the cap just before the reset and again just after it. A
//! full payment history avoids that but grows without bound. Hourly buckets sit in between: storage
//! holds at most 25 entries, and a bucket is dropped only when every second of it is at least 24
//! hours old. The total therefore never understates what was spent in the last 24 hours, so the cap
//! holds for *every* 24 hour interval. The cost is that budget frees up to one hour late.

use crate::types::Bucket;
use soroban_sdk::Vec;

pub const WINDOW_SECS: u64 = 24 * 60 * 60;
pub const BUCKET_SECS: u64 = 60 * 60;
const WINDOW_BUCKETS: u64 = WINDOW_SECS / BUCKET_SECS;

fn is_live(bucket: &Bucket, current_hour: u64) -> bool {
    bucket.hour + WINDOW_BUCKETS >= current_hour
}

/// Total that still counts against the cap at `now`.
pub fn spent(buckets: &Vec<Bucket>, now: u64) -> i128 {
    let hour = now / BUCKET_SECS;
    buckets
        .iter()
        .filter(|b| is_live(b, hour))
        .map(|b| b.amount)
        .sum()
}

/// Add `amount` at `now`. Returns the new buckets, or `None` if that would exceed `cap`.
pub fn record(buckets: &Vec<Bucket>, now: u64, amount: i128, cap: i128) -> Option<Vec<Bucket>> {
    if spent(buckets, now).checked_add(amount)? > cap {
        return None;
    }
    let hour = now / BUCKET_SECS;
    let mut next = Vec::new(buckets.env());
    let mut current = amount;
    for bucket in buckets.iter().filter(|b| is_live(b, hour)) {
        if bucket.hour == hour {
            current += bucket.amount;
        } else {
            next.push_back(bucket);
        }
    }
    next.push_back(Bucket {
        hour,
        amount: current,
    });
    Some(next)
}
