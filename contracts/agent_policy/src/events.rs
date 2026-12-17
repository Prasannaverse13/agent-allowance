use crate::{oz::Signer, types::AgentConfig};
use soroban_sdk::{contractevent, Address};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentAdded {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub rule_id: u32,
    pub signer: Signer,
    pub token: Address,
    pub config: AgentConfig,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentUpdated {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub rule_id: u32,
    pub config: AgentConfig,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentRevoked {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub rule_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentRemoved {
    #[topic]
    pub smart_account: Address,
    #[topic]
    pub rule_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Paused {
    #[topic]
    pub smart_account: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Unpaused {
    #[topic]
    pub smart_account: Address,
}
