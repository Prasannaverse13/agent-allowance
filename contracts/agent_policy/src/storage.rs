use crate::{
    error::AgentPolicyError,
    oz::Signer,
    types::{AgentConfig, Bucket},
};
use soroban_sdk::{contracttype, panic_with_error, Address, Env, Vec};

const DAY_IN_LEDGERS: u32 = 17_280;
const EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;
const EXTEND_THRESHOLD: u32 = EXTEND_TO - 7 * DAY_IN_LEDGERS;

/// Everything is persistent. A transaction cannot treat an archived entry as missing: it has to
/// restore it first. So an expired TTL can never turn a revoked or paused agent back on.
#[contracttype]
enum Key {
    Agent(Address, u32),
    /// Kept apart from `Agent` so that a payment rewrites only this small entry.
    Window(Address, u32),
    Paused(Address),
}

#[contracttype]
#[derive(Clone)]
pub struct AgentRecord {
    pub signer: Signer,
    pub token: Address,
    pub config: AgentConfig,
    pub revoked: bool,
}

fn extend(e: &Env, key: &Key) {
    e.storage()
        .persistent()
        .extend_ttl(key, EXTEND_THRESHOLD, EXTEND_TO);
}

pub fn extend_instance(e: &Env) {
    e.storage()
        .instance()
        .extend_ttl(EXTEND_THRESHOLD, EXTEND_TO);
}

pub fn has_agent(e: &Env, account: &Address, rule_id: u32) -> bool {
    e.storage()
        .persistent()
        .has(&Key::Agent(account.clone(), rule_id))
}

pub fn get_agent(e: &Env, account: &Address, rule_id: u32) -> AgentRecord {
    e.storage()
        .persistent()
        .get(&Key::Agent(account.clone(), rule_id))
        .unwrap_or_else(|| panic_with_error!(e, AgentPolicyError::NotInstalled))
}

pub fn set_agent(e: &Env, account: &Address, rule_id: u32, record: &AgentRecord) {
    let key = Key::Agent(account.clone(), rule_id);
    e.storage().persistent().set(&key, record);
    extend(e, &key);
}

pub fn extend_agent(e: &Env, account: &Address, rule_id: u32) {
    extend(e, &Key::Agent(account.clone(), rule_id));
}

pub fn remove_agent(e: &Env, account: &Address, rule_id: u32) {
    let storage = e.storage().persistent();
    storage.remove(&Key::Agent(account.clone(), rule_id));
    storage.remove(&Key::Window(account.clone(), rule_id));
}

pub fn get_window(e: &Env, account: &Address, rule_id: u32) -> Vec<Bucket> {
    e.storage()
        .persistent()
        .get(&Key::Window(account.clone(), rule_id))
        .unwrap_or_else(|| Vec::new(e))
}

pub fn set_window(e: &Env, account: &Address, rule_id: u32, buckets: &Vec<Bucket>) {
    let key = Key::Window(account.clone(), rule_id);
    e.storage().persistent().set(&key, buckets);
    extend(e, &key);
}

pub fn is_paused(e: &Env, account: &Address) -> bool {
    e.storage()
        .persistent()
        .get(&Key::Paused(account.clone()))
        .unwrap_or(false)
}

pub fn set_paused(e: &Env, account: &Address, paused: bool) {
    let key = Key::Paused(account.clone());
    e.storage().persistent().set(&key, &paused);
    extend(e, &key);
}
