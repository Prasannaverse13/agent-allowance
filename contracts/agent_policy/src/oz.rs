//! Types of the OpenZeppelin smart account interface that cross the contract boundary.
//!
//! `stellar-accounts` 0.8.0 is built on `soroban-sdk` 28, and its types cannot be mixed with
//! `soroban-sdk` 30. These definitions encode to the same XDR. `tests/smart_account.rs` proves that
//! against the account WASM that is deployed on testnet.

use soroban_sdk::{contracttype, Address, Bytes, BytesN, String, Vec};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Signer {
    /// A Stellar address that authorizes with its own `require_auth`.
    Delegated(Address),
    /// A verifier contract and the public key it checks signatures against.
    External(Address, Bytes),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ContextRuleType {
    Default,
    CallContract(Address),
    CreateContract(BytesN<32>),
    CreateContractExternalRef(Address, String),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContextRule {
    pub id: u32,
    pub context_type: ContextRuleType,
    pub name: String,
    pub signers: Vec<Signer>,
    pub signer_ids: Vec<u32>,
    pub policies: Vec<Address>,
    pub policy_ids: Vec<u32>,
    pub valid_until: Option<u32>,
}
