use super::setup::{Setup, NOW, RULE_ID, USDC};
use crate::{
    AgentAdded, AgentConfig, AgentPolicyError as E, AgentRevoked, ContextRuleType, Signer,
    BUCKET_SECS, MAX_PAYEES, WINDOW_SECS,
};
use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, Events},
    vec, Address, Bytes, Env, Event, IntoVal, Symbol, Vec,
};

const CENT: i128 = USDC / 100;

fn refused(error: E) -> Result<(), u32> {
    Err(error as u32)
}

// ---- payments ----

#[test]
fn allows_a_payment_within_every_limit() {
    let s = Setup::new();
    assert_eq!(s.pay(&s.payee, CENT), Ok(()));
    let status = s.policy.get_agent(&s.account, &RULE_ID);
    assert_eq!(status.spent_in_window, CENT);
    assert_eq!(status.remaining, USDC - CENT);
}

#[test]
fn enforce_emits_no_event() {
    let s = Setup::new();
    s.pay(&s.payee, CENT).unwrap();
    assert!(
        s.env.events().all().events().is_empty(),
        "x402 facilitators reject payments with extra events"
    );
}

#[test]
fn per_tx_max_is_inclusive() {
    let s = Setup::new();
    assert_eq!(s.pay(&s.payee, USDC / 2 + 1), refused(E::PerTxMaxExceeded));
    assert_eq!(s.pay(&s.payee, USDC / 2), Ok(()));
}

#[test]
fn daily_cap_is_inclusive_and_refusals_cost_nothing() {
    let s = Setup::new();
    s.pay(&s.payee, USDC / 2).unwrap();
    s.pay(&s.payee, USDC / 2 - CENT).unwrap();
    assert_eq!(s.pay(&s.payee, CENT + 1), refused(E::DailyCapExceeded));
    assert_eq!(s.spent(), USDC - CENT);
    assert_eq!(s.pay(&s.payee, CENT), Ok(()));
    assert_eq!(s.pay(&s.payee, 1), refused(E::DailyCapExceeded));
}

#[test]
fn only_listed_payees_can_be_paid() {
    let s = Setup::new();
    let rogue = Address::generate(&s.env);
    assert_eq!(s.pay(&rogue, CENT), refused(E::PayeeNotAllowed));
    assert_eq!(s.spent(), 0);
}

#[test]
fn zero_and_negative_amounts_are_refused() {
    let s = Setup::new();
    assert_eq!(s.pay(&s.payee, 0), refused(E::InvalidAmount));
    assert_eq!(s.pay(&s.payee, -CENT), refused(E::InvalidAmount));
}

#[test]
fn key_stops_working_at_its_expiry_second() {
    let s = Setup::new();
    s.advance(30 * 86_400 - 1);
    assert_eq!(s.pay(&s.payee, CENT), Ok(()));
    s.advance(1);
    assert_eq!(s.pay(&s.payee, CENT), refused(E::AgentExpired));
}

// ---- window ----

#[test]
fn budget_returns_after_the_window_passes() {
    let s = Setup::new();
    s.pay(&s.payee, USDC / 2).unwrap();
    s.pay(&s.payee, USDC / 2).unwrap();
    s.advance(WINDOW_SECS - 1);
    assert_eq!(s.pay(&s.payee, 1), refused(E::DailyCapExceeded));
    s.advance(BUCKET_SECS + 1);
    assert_eq!(s.spent(), 0);
    assert_eq!(s.pay(&s.payee, USDC / 2), Ok(()));
}

#[test]
fn budget_returns_hour_by_hour() {
    let s = Setup::new();
    s.pay(&s.payee, USDC / 2).unwrap();
    s.advance(12 * BUCKET_SECS);
    s.pay(&s.payee, USDC / 2).unwrap();
    s.advance(13 * BUCKET_SECS);
    assert_eq!(s.spent(), USDC / 2, "only the first payment has aged out");
}

/// A fixed daily window would allow twice the cap around its reset. This one must not.
#[test]
fn cap_cannot_be_doubled_around_a_day_boundary() {
    let s = Setup::new();
    let seconds_to_midnight = 86_400 - NOW % 86_400;
    s.advance(seconds_to_midnight - 1);
    s.pay(&s.payee, USDC / 2).unwrap();
    s.pay(&s.payee, USDC / 2).unwrap();
    s.advance(2);
    assert_eq!(s.pay(&s.payee, 1), refused(E::DailyCapExceeded));
}

// ---- revoke, pause, update ----

#[test]
fn revoke_is_immediate_and_final() {
    let s = Setup::new();
    s.pay(&s.payee, CENT).unwrap();
    s.policy.revoke_agent(&s.account, &RULE_ID);
    assert_eq!(
        s.env.events().all(),
        [AgentRevoked {
            smart_account: s.account.clone(),
            rule_id: RULE_ID
        }
        .to_xdr(&s.env, &s.policy.address)]
    );
    assert_eq!(s.pay(&s.payee, CENT), refused(E::AgentRevoked));
    assert!(s
        .policy
        .try_update_agent(&s.account, &RULE_ID, &s.config())
        .is_err());
    assert!(s.policy.try_revoke_agent(&s.account, &RULE_ID).is_err());
}

#[test]
fn pause_stops_agents_until_unpause() {
    let s = Setup::new();
    s.policy.pause(&s.account);
    assert!(s.policy.is_paused(&s.account));
    assert_eq!(s.pay(&s.payee, CENT), refused(E::AccountPaused));
    s.policy.unpause(&s.account);
    assert_eq!(s.pay(&s.payee, CENT), Ok(()));
}

#[test]
fn pausing_one_account_leaves_others_alone() {
    let s = Setup::new();
    s.policy.pause(&Address::generate(&s.env));
    assert_eq!(s.pay(&s.payee, CENT), Ok(()));
}

#[test]
fn update_replaces_limits_but_keeps_the_spend() {
    let s = Setup::new();
    s.pay(&s.payee, USDC / 2).unwrap();
    let new_payee = Address::generate(&s.env);
    s.policy.update_agent(
        &s.account,
        &RULE_ID,
        &AgentConfig {
            daily_cap: USDC / 4,
            per_tx_max: USDC / 4,
            payees: vec![&s.env, new_payee.clone()],
            ..s.config()
        },
    );
    let status = s.policy.get_agent(&s.account, &RULE_ID);
    assert_eq!((status.spent_in_window, status.remaining), (USDC / 2, 0));
    assert_eq!(s.pay(&s.payee, 1), refused(E::PayeeNotAllowed));
    assert_eq!(s.pay(&new_payee, 1), refused(E::DailyCapExceeded));
}

// ---- what the agent may sign ----

#[test]
fn token_calls_other_than_transfer_are_refused() {
    let s = Setup::new();
    let signers = vec![&s.env, s.agent.clone()];
    let transfer = symbol_short!("transfer");
    let (account, payee, other) = (
        s.account.clone(),
        s.payee.clone(),
        Address::generate(&s.env),
    );
    let calls = [
        // An allowance would let someone else pull funds past every limit.
        s.call(
            &s.token,
            Symbol::new(&s.env, "approve"),
            (account.clone(), payee.clone(), CENT, 1_000_u32).into_val(&s.env),
        ),
        // Another token.
        s.call(
            &other,
            transfer.clone(),
            (account.clone(), payee.clone(), CENT).into_val(&s.env),
        ),
        // Another source.
        s.call(
            &s.token,
            transfer.clone(),
            (payee.clone(), payee.clone(), CENT).into_val(&s.env),
        ),
        // Wrong amount type.
        s.call(
            &s.token,
            transfer.clone(),
            (account.clone(), payee.clone(), CENT as u64).into_val(&s.env),
        ),
        // Wrong number of arguments.
        s.call(&s.token, transfer, (account, payee).into_val(&s.env)),
    ];
    for call in calls {
        assert_eq!(s.enforce(&call, &signers), refused(E::OnlyTransferAllowed));
    }
}

#[test]
fn payment_without_the_agent_signature_is_refused() {
    let s = Setup::new();
    let context = s.transfer(&s.payee, CENT);
    assert_eq!(
        s.enforce(&context, &Vec::new(&s.env)),
        refused(E::AgentSignatureMissing)
    );
    let stranger = vec![&s.env, Signer::Delegated(Address::generate(&s.env))];
    assert_eq!(
        s.enforce(&context, &stranger),
        refused(E::AgentSignatureMissing)
    );
}

// ---- access control ----

#[test]
fn every_change_needs_the_smart_account() {
    let s = Setup::new();
    s.env.set_auths(&[]);
    let (account, rule, config) = (&s.account, &s.rule(), &s.config());
    let signers = vec![&s.env, s.agent.clone()];
    let payment = s.transfer(&s.payee, 1);
    assert!(s.policy.try_install(config, rule, account).is_err());
    assert!(s
        .policy
        .try_enforce(&payment, &signers, rule, account)
        .is_err());
    assert!(s.policy.try_uninstall(rule, account).is_err());
    assert!(s
        .policy
        .try_update_agent(account, &RULE_ID, config)
        .is_err());
    assert!(s.policy.try_revoke_agent(account, &RULE_ID).is_err());
    assert!(s.policy.try_pause(account).is_err());
    assert!(s.policy.try_unpause(account).is_err());

    let status = s.policy.get_agent(account, &RULE_ID);
    assert!(!status.revoked && !status.paused && status.spent_in_window == 0);
}

// ---- install ----

fn install_error(s: &Setup, config: AgentConfig) -> u32 {
    s.policy
        .try_install(&config, &s.rule(), &s.account)
        .expect_err("install should fail")
        .expect("should be a contract error")
        .get_code()
}

#[test]
fn install_announces_the_agent() {
    let s = Setup::new();
    assert_eq!(
        s.env.events().all(),
        [AgentAdded {
            smart_account: s.account.clone(),
            rule_id: RULE_ID,
            signer: s.agent.clone(),
            token: s.token.clone(),
            config: s.config(),
        }
        .to_xdr(&s.env, &s.policy.address)]
    );
}

#[test]
fn install_rejects_bad_limits() {
    let s = Setup::without_agent();
    for (daily_cap, per_tx_max) in [(0, 0), (USDC, 0), (USDC, -1), (CENT, USDC)] {
        let config = AgentConfig {
            daily_cap,
            per_tx_max,
            ..s.config()
        };
        assert_eq!(install_error(&s, config), E::InvalidLimits as u32);
    }
    let too_many =
        |env: &Env| Vec::from_iter(env, (0..=MAX_PAYEES).map(|_| Address::generate(env)));
    for payees in [Vec::new(&s.env), too_many(&s.env)] {
        let config = AgentConfig {
            payees,
            ..s.config()
        };
        assert_eq!(install_error(&s, config), E::InvalidPayees as u32);
    }
    let config = AgentConfig {
        expires_at: NOW,
        ..s.config()
    };
    assert_eq!(install_error(&s, config), E::InvalidExpiry as u32);
}

#[test]
fn install_rejects_rules_that_are_too_broad() {
    let s = Setup::without_agent();
    let error_for = |rule| {
        s.policy
            .try_install(&s.config(), &rule, &s.account)
            .unwrap_err()
            .unwrap()
            .get_code()
    };
    let mut rule = s.rule();
    rule.context_type = ContextRuleType::Default;
    assert_eq!(error_for(rule), E::RuleNotScopedToToken as u32);

    let mut rule = s.rule();
    rule.signers
        .push_back(Signer::External(s.payee.clone(), Bytes::new(&s.env)));
    assert_eq!(error_for(rule), E::ExactlyOneSignerRequired as u32);
}

#[test]
fn install_twice_is_refused_so_spend_cannot_be_reset() {
    let s = Setup::new();
    assert_eq!(install_error(&s, s.config()), E::AlreadyInstalled as u32);
}

#[test]
fn uninstall_removes_the_agent() {
    let s = Setup::new();
    s.policy.uninstall(&s.rule(), &s.account);
    assert!(s.policy.try_get_agent(&s.account, &RULE_ID).is_err());
    assert_eq!(s.pay(&s.payee, CENT), refused(E::NotInstalled));
}

// ---- check ----

#[test]
fn check_explains_without_recording() {
    let s = Setup::new();
    let check = |to: &Address, amount| {
        s.policy
            .try_check(&s.account, &RULE_ID, to, &amount)
            .map(|_| ())
            .map_err(|e| e.unwrap())
    };
    assert_eq!(check(&s.payee, CENT), Ok(()));
    assert_eq!(check(&s.payee, 2 * USDC), Err(E::PerTxMaxExceeded));
    assert_eq!(check(&s.account, CENT), Err(E::PayeeNotAllowed));
    assert_eq!(s.spent(), 0);
}
