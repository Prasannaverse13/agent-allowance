//! # AgentPolicy
//!
//! A policy contract for [OpenZeppelin smart accounts][oz] that limits what an AI agent's key can
//! spend. The owner gives the agent its own context rule, scoped to one token contract, and attaches
//! this policy to it. The account then calls [`AgentPolicy::enforce`] inside `__check_auth` for every
//! payment the agent signs, so a payment outside the limits never settles.
//!
//! The contract is multi-tenant and has no admin. State is keyed by `(smart_account, rule_id)` and
//! only the smart account itself can change it.
//!
//! ## Why `enforce` emits no event
//!
//! x402 facilitators reject a payment when its simulation shows any contract event other than the
//! token `transfer`. An event here would make every x402 payment fail. Successful spends are visible
//! as the token's own `transfer` event, and as the stored window that [`AgentPolicy::get_agent`]
//! returns.
//!
//! [oz]: https://docs.openzeppelin.com/stellar-contracts/accounts/smart-account
#![no_std]

mod error;
mod events;
mod oz;
mod storage;
mod types;
mod window;

#[cfg(test)]
extern crate std;
#[cfg(test)]
mod test;

pub use error::AgentPolicyError;
pub use events::*;
pub use oz::{ContextRule, ContextRuleType, Signer};
pub use types::{AgentConfig, AgentStatus, Bucket};
pub use window::{BUCKET_SECS, WINDOW_SECS};

use error::AgentPolicyError as Error;
use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractimpl, panic_with_error, symbol_short, Address, Env, TryFromVal, Vec,
};
use storage::AgentRecord;

/// Upper bound on the allowlist, so that reading it stays cheap on every payment.
pub const MAX_PAYEES: u32 = 20;

#[contract]
pub struct AgentPolicy;

/// The OpenZeppelin `Policy` interface. Only smart accounts call these.
#[contractimpl]
impl AgentPolicy {
    /// Add an agent. Runs when the owner creates a context rule with this policy attached.
    ///
    /// The rule must be scoped to a single token contract and have exactly one signer: the agent.
    pub fn install(
        e: Env,
        install_params: AgentConfig,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();

        let ContextRuleType::CallContract(token) = context_rule.context_type else {
            panic_with_error!(&e, Error::RuleNotScopedToToken)
        };
        if context_rule.signers.len() != 1 {
            panic_with_error!(&e, Error::ExactlyOneSignerRequired)
        }
        if storage::has_agent(&e, &smart_account, context_rule.id) {
            panic_with_error!(&e, Error::AlreadyInstalled)
        }
        validate_config(&e, &install_params);

        let signer = context_rule.signers.get_unchecked(0);
        let record = AgentRecord {
            signer: signer.clone(),
            token: token.clone(),
            config: install_params.clone(),
            revoked: false,
        };
        storage::set_agent(&e, &smart_account, context_rule.id, &record);
        storage::extend_instance(&e);

        AgentAdded {
            smart_account,
            rule_id: context_rule.id,
            signer,
            token,
            config: install_params,
        }
        .publish(&e);
    }

    /// Check a payment against the agent's limits and record it. Panics if any limit is broken,
    /// which makes the smart account refuse the authorization and the whole transaction revert.
    pub fn enforce(
        e: Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();

        let record = storage::get_agent(&e, &smart_account, context_rule.id);
        // With a policy attached, the account no longer insists that the rule's signer signed.
        // That check is ours to make.
        if !authenticated_signers.contains(&record.signer) {
            panic_with_error!(&e, Error::AgentSignatureMissing)
        }
        let (payee, amount) = parse_transfer(&e, &context, &record.token, &smart_account);

        match evaluate(&e, &smart_account, context_rule.id, &record, &payee, amount) {
            Ok(buckets) => storage::set_window(&e, &smart_account, context_rule.id, &buckets),
            Err(error) => panic_with_error!(&e, error),
        }
        storage::extend_agent(&e, &smart_account, context_rule.id);
    }

    /// Forget an agent. Runs when the owner removes the context rule or detaches this policy.
    pub fn uninstall(e: Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        storage::get_agent(&e, &smart_account, context_rule.id);
        storage::remove_agent(&e, &smart_account, context_rule.id);
        AgentRemoved {
            smart_account,
            rule_id: context_rule.id,
        }
        .publish(&e);
    }
}

/// Owner controls and read-only views.
#[contractimpl]
impl AgentPolicy {
    /// Replace an agent's limits. What it already spent in the window still counts.
    pub fn update_agent(e: Env, smart_account: Address, rule_id: u32, config: AgentConfig) {
        smart_account.require_auth();
        let mut record = storage::get_agent(&e, &smart_account, rule_id);
        if record.revoked {
            panic_with_error!(&e, Error::AgentRevoked)
        }
        validate_config(&e, &config);
        record.config = config.clone();
        storage::set_agent(&e, &smart_account, rule_id, &record);
        storage::extend_instance(&e);
        AgentUpdated {
            smart_account,
            rule_id,
            config,
        }
        .publish(&e);
    }

    /// Kill one agent. Takes effect in the same ledger and cannot be undone: to bring an agent back,
    /// add it again with a new key.
    pub fn revoke_agent(e: Env, smart_account: Address, rule_id: u32) {
        smart_account.require_auth();
        let mut record = storage::get_agent(&e, &smart_account, rule_id);
        if record.revoked {
            panic_with_error!(&e, Error::AgentRevoked)
        }
        record.revoked = true;
        storage::set_agent(&e, &smart_account, rule_id, &record);
        AgentRevoked {
            smart_account,
            rule_id,
        }
        .publish(&e);
    }

    /// Stop every agent on this smart account at once. The owner's own signer is not affected.
    pub fn pause(e: Env, smart_account: Address) {
        smart_account.require_auth();
        storage::set_paused(&e, &smart_account, true);
        Paused { smart_account }.publish(&e);
    }

    /// Let this account's agents spend again.
    pub fn unpause(e: Env, smart_account: Address) {
        smart_account.require_auth();
        storage::set_paused(&e, &smart_account, false);
        Unpaused { smart_account }.publish(&e);
    }

    pub fn is_paused(e: Env, smart_account: Address) -> bool {
        storage::is_paused(&e, &smart_account)
    }

    /// Limits, state and current spend of an agent.
    pub fn get_agent(e: Env, smart_account: Address, rule_id: u32) -> AgentStatus {
        let record = storage::get_agent(&e, &smart_account, rule_id);
        let buckets = storage::get_window(&e, &smart_account, rule_id);
        let spent = window::spent(&buckets, e.ledger().timestamp());
        AgentStatus {
            signer: record.signer,
            token: record.token,
            remaining: (record.config.daily_cap - spent).max(0),
            config: record.config,
            revoked: record.revoked,
            paused: storage::is_paused(&e, &smart_account),
            spent_in_window: spent,
        }
    }

    /// Dry run of the limits `enforce` applies, without a signature. Returns the first broken limit,
    /// so a client can explain a refusal.
    pub fn check(
        e: Env,
        smart_account: Address,
        rule_id: u32,
        payee: Address,
        amount: i128,
    ) -> Result<(), AgentPolicyError> {
        let record = storage::get_agent(&e, &smart_account, rule_id);
        evaluate(&e, &smart_account, rule_id, &record, &payee, amount).map(|_| ())
    }
}

/// The single place where limits are decided. Returns the spend window to store if allowed.
fn evaluate(
    e: &Env,
    smart_account: &Address,
    rule_id: u32,
    record: &AgentRecord,
    payee: &Address,
    amount: i128,
) -> Result<Vec<Bucket>, Error> {
    let config = &record.config;
    let now = e.ledger().timestamp();

    if record.revoked {
        return Err(Error::AgentRevoked);
    }
    if storage::is_paused(e, smart_account) {
        return Err(Error::AccountPaused);
    }
    if now >= config.expires_at {
        return Err(Error::AgentExpired);
    }
    if amount <= 0 {
        return Err(Error::InvalidAmount);
    }
    if !config.payees.contains(payee) {
        return Err(Error::PayeeNotAllowed);
    }
    if amount > config.per_tx_max {
        return Err(Error::PerTxMaxExceeded);
    }
    let buckets = storage::get_window(e, smart_account, rule_id);
    window::record(&buckets, now, amount, config.daily_cap).ok_or(Error::DailyCapExceeded)
}

/// Accept only `token.transfer(from = smart_account, to, amount)`. Everything else the token offers,
/// `approve` above all, would let the agent move money around the limits.
fn parse_transfer(
    e: &Env,
    context: &Context,
    token: &Address,
    smart_account: &Address,
) -> (Address, i128) {
    let Context::Contract(ContractContext {
        contract,
        fn_name,
        args,
    }) = context
    else {
        panic_with_error!(e, Error::OnlyTransferAllowed)
    };
    if contract != token || *fn_name != symbol_short!("transfer") || args.len() != 3 {
        panic_with_error!(e, Error::OnlyTransferAllowed)
    }
    let from = Address::try_from_val(e, &args.get_unchecked(0));
    // A muxed `to` is not a plain address, so it fails here. Payees are matched exactly.
    let to = Address::try_from_val(e, &args.get_unchecked(1));
    let amount = i128::try_from_val(e, &args.get_unchecked(2));
    match (from, to, amount) {
        (Ok(from), Ok(to), Ok(amount)) if from == *smart_account => (to, amount),
        _ => panic_with_error!(e, Error::OnlyTransferAllowed),
    }
}

fn validate_config(e: &Env, config: &AgentConfig) {
    if config.per_tx_max <= 0 || config.daily_cap < config.per_tx_max {
        panic_with_error!(e, Error::InvalidLimits)
    }
    if config.payees.is_empty() || config.payees.len() > MAX_PAYEES {
        panic_with_error!(e, Error::InvalidPayees)
    }
    if config.expires_at <= e.ledger().timestamp() {
        panic_with_error!(e, Error::InvalidExpiry)
    }
}
