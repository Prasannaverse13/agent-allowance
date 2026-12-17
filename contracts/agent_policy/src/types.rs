use crate::oz::Signer;
use soroban_sdk::{contracttype, Address, Vec};

/// Limits the owner sets for one agent. Amounts are in the token's smallest unit.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentConfig {
    /// Most the agent can spend in any 24 hours.
    pub daily_cap: i128,
    /// Unix time in seconds from which the key stops working.
    pub expires_at: u64,
    /// The only addresses the agent can pay.
    pub payees: Vec<Address>,
    /// Most the agent can spend in one payment.
    pub per_tx_max: i128,
}

/// Amount spent during one hour. `hour` is the ledger timestamp divided by [`crate::BUCKET_SECS`].
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bucket {
    pub hour: u64,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentStatus {
    pub signer: Signer,
    pub token: Address,
    pub config: AgentConfig,
    pub revoked: bool,
    pub paused: bool,
    pub spent_in_window: i128,
    pub remaining: i128,
}
