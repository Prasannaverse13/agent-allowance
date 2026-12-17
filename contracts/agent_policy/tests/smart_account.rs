//! Runs the policy inside the real OpenZeppelin smart account.
//!
//! `testdata/` holds the exact WASM that testnet runs (fetched by hash with `stellar contract
//! fetch`), so these tests cover the cross-contract encoding, the Ed25519 signature check and the
//! account's rule matching, not only our own code.

use agent_policy::{AgentConfig, AgentPolicy, AgentPolicyClient, AgentPolicyError as E};
use ed25519_dalek::{Signer as _, SigningKey};
use soroban_sdk::{
    auth::{Context, ContractContext},
    map, symbol_short,
    testutils::{Address as _, Ledger},
    vec,
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Error, IntoVal, Map, String, Symbol, Val, Vec,
};

mod account {
    soroban_sdk::contractimport!(file = "testdata/oz_smart_account_v0.8.0.wasm");
}
mod verifier {
    soroban_sdk::contractimport!(file = "testdata/oz_ed25519_verifier.wasm");
}

const USDC: i128 = 10_000_000;
const OWNER_RULE: u32 = 0;

struct Setup {
    env: Env,
    account: account::Client<'static>,
    policy: AgentPolicyClient<'static>,
    verifier: Address,
    token: Address,
    payee: Address,
    owner_key: SigningKey,
    agent_key: SigningKey,
    agent_rule: u32,
}

fn signer(env: &Env, verifier: &Address, key: &SigningKey) -> account::Signer {
    let public_key = Bytes::from_array(env, &key.verifying_key().to_bytes());
    account::Signer::External(verifier.clone(), public_key)
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_800_000_000);
    let verifier = env.register(verifier::WASM, ());
    let (owner_key, agent_key) = (
        SigningKey::from_bytes(&[1; 32]),
        SigningKey::from_bytes(&[2; 32]),
    );
    let owner = signer(&env, &verifier, &owner_key);
    let account_id = env.register(
        account::WASM,
        (vec![&env, owner], Map::<Address, Val>::new(&env)),
    );
    let account = account::Client::new(&env, &account_id);
    let policy = AgentPolicyClient::new(&env, &env.register(AgentPolicy, ()));
    let (token, payee) = (Address::generate(&env), Address::generate(&env));

    let config = AgentConfig {
        daily_cap: USDC,
        per_tx_max: USDC / 2,
        payees: vec![&env, payee.clone()],
        expires_at: env.ledger().timestamp() + 86_400,
    };
    let rule = account.add_context_rule(
        &account::ContextRuleType::CallContract(token.clone()),
        &String::from_str(&env, "agent"),
        &None,
        &vec![&env, signer(&env, &verifier, &agent_key)],
        &map![&env, (policy.address.clone(), config.into_val(&env))],
    );
    Setup {
        agent_rule: rule.id,
        env,
        account,
        policy,
        verifier,
        token,
        payee,
        owner_key,
        agent_key,
    }
}

impl Setup {
    fn transfer(&self, to: &Address, amount: i128) -> Context {
        Context::Contract(ContractContext {
            contract: self.token.clone(),
            fn_name: symbol_short!("transfer"),
            args: (self.account.address.clone(), to.clone(), amount).into_val(&self.env),
        })
    }

    /// Sign `context` with `key` under `rule_id` and run the account's `__check_auth`.
    fn authorize(&self, key: &SigningKey, rule_id: u32, context: Context) -> Result<(), Error> {
        let env = &self.env;
        let payload = BytesN::from_array(env, &[9; 32]);
        let rule_ids = vec![env, rule_id];
        let preimage = account::AuthDigestPreimage {
            account: self.account.address.clone(),
            signature_payload: payload.clone(),
            context_rule_ids: rule_ids.clone(),
        };
        let digest = env.crypto().sha256(&preimage.to_xdr(env)).to_array();
        let signature = Bytes::from_array(env, &key.sign(&digest).to_bytes());
        let signatures = account::AuthPayload {
            context_rule_ids: rule_ids,
            signers: map![env, (signer(env, &self.verifier, key), signature)],
        };
        env.try_invoke_contract_check_auth::<Error>(
            &self.account.address,
            &payload,
            signatures.into_val(env),
            &vec![env, context],
        )
        .map_err(|e| e.expect("should convert to an error code"))
    }

    fn agent_pays(&self, to: &Address, amount: i128) -> Result<(), Error> {
        self.authorize(&self.agent_key, self.agent_rule, self.transfer(to, amount))
    }
}

fn refused(error: E) -> Result<(), Error> {
    Err(Error::from_contract_error(error as u32))
}

#[test]
fn agent_pays_within_limits_and_the_spend_is_recorded() {
    let s = setup();
    assert_eq!(s.agent_pays(&s.payee, USDC / 4), Ok(()));
    let status = s.policy.get_agent(&s.account.address, &s.agent_rule);
    assert_eq!(status.spent_in_window, USDC / 4);
}

#[test]
fn account_refuses_what_the_policy_refuses() {
    let s = setup();
    let rogue = Address::generate(&s.env);
    assert_eq!(s.agent_pays(&rogue, 1), refused(E::PayeeNotAllowed));
    assert_eq!(s.agent_pays(&s.payee, USDC), refused(E::PerTxMaxExceeded));
    s.agent_pays(&s.payee, USDC / 2).unwrap();
    s.agent_pays(&s.payee, USDC / 2).unwrap();
    assert_eq!(s.agent_pays(&s.payee, 1), refused(E::DailyCapExceeded));
}

#[test]
fn revoke_and_pause_reach_the_account() {
    let s = setup();
    s.policy.pause(&s.account.address);
    assert_eq!(s.agent_pays(&s.payee, 1), refused(E::AccountPaused));
    s.policy.unpause(&s.account.address);
    s.policy.revoke_agent(&s.account.address, &s.agent_rule);
    assert_eq!(s.agent_pays(&s.payee, 1), refused(E::AgentRevoked));
}

#[test]
fn agent_key_cannot_use_the_owner_rule_or_call_other_contracts() {
    let s = setup();
    let to_payee = s.transfer(&s.payee, 1);
    assert!(s.authorize(&s.agent_key, OWNER_RULE, to_payee).is_err());

    let lift_own_limits = Context::Contract(ContractContext {
        contract: s.policy.address.clone(),
        fn_name: Symbol::new(&s.env, "update_agent"),
        args: Vec::new(&s.env),
    });
    for rule in [s.agent_rule, OWNER_RULE] {
        let attempt = s.authorize(&s.agent_key, rule, lift_own_limits.clone());
        assert!(attempt.is_err());
    }
}

#[test]
fn owner_is_not_limited_by_the_agent_policy() {
    let s = setup();
    let rogue = Address::generate(&s.env);
    s.policy.pause(&s.account.address);
    let big_payment = s.transfer(&rogue, 100 * USDC);
    assert_eq!(s.authorize(&s.owner_key, OWNER_RULE, big_payment), Ok(()));
}

#[test]
fn signature_from_another_key_is_refused_under_the_agent_rule() {
    let s = setup();
    let stranger = SigningKey::from_bytes(&[3; 32]);
    let payment = s.transfer(&s.payee, 1);
    assert!(s.authorize(&stranger, s.agent_rule, payment).is_err());
}
