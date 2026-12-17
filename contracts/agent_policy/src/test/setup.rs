use crate::{AgentConfig, AgentPolicy, AgentPolicyClient, ContextRule, ContextRuleType, Signer};
use soroban_sdk::{
    auth::{Context, ContractContext},
    contract, contractimpl, symbol_short,
    testutils::{Address as _, Ledger},
    vec, Address, Bytes, Env, IntoVal, String, Symbol, Val, Vec,
};

pub const NOW: u64 = 1_800_000_000;
pub const RULE_ID: u32 = 1;
pub const USDC: i128 = 10_000_000;

/// Stands in for a smart account. `tests/smart_account.rs` uses the real one.
#[contract]
struct Account;
#[contractimpl]
impl Account {}

pub struct Setup {
    pub env: Env,
    pub policy: AgentPolicyClient<'static>,
    pub account: Address,
    pub token: Address,
    pub payee: Address,
    pub agent: Signer,
}

impl Setup {
    /// Cap 1 USDC per day, 0.5 USDC per payment, one payee, expires in 30 days.
    pub fn new() -> Self {
        let setup = Self::without_agent();
        setup
            .policy
            .install(&setup.config(), &setup.rule(), &setup.account);
        setup
    }

    pub fn without_agent() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(NOW);
        let policy = AgentPolicyClient::new(&env, &env.register(AgentPolicy, ()));
        let account = env.register(Account, ());
        let agent = Signer::External(Address::generate(&env), Bytes::from_array(&env, &[7; 32]));
        Self {
            policy,
            account,
            token: Address::generate(&env),
            payee: Address::generate(&env),
            agent,
            env,
        }
    }

    pub fn config(&self) -> AgentConfig {
        AgentConfig {
            daily_cap: USDC,
            per_tx_max: USDC / 2,
            payees: vec![&self.env, self.payee.clone()],
            expires_at: NOW + 30 * 86_400,
        }
    }

    pub fn rule(&self) -> ContextRule {
        ContextRule {
            id: RULE_ID,
            context_type: ContextRuleType::CallContract(self.token.clone()),
            name: String::from_str(&self.env, "agent"),
            signers: vec![&self.env, self.agent.clone()],
            signer_ids: vec![&self.env, 1],
            policies: vec![&self.env, self.policy.address.clone()],
            policy_ids: vec![&self.env, 0],
            valid_until: None,
        }
    }

    pub fn call(&self, contract: &Address, fn_name: Symbol, args: Vec<Val>) -> Context {
        Context::Contract(ContractContext {
            contract: contract.clone(),
            fn_name,
            args,
        })
    }

    pub fn transfer(&self, to: &Address, amount: i128) -> Context {
        let args = (self.account.clone(), to.clone(), amount).into_val(&self.env);
        self.call(&self.token, symbol_short!("transfer"), args)
    }

    /// Enforce as the smart account would. Returns the contract error code on refusal.
    pub fn enforce(&self, context: &Context, signers: &Vec<Signer>) -> Result<(), u32> {
        match self
            .policy
            .try_enforce(context, signers, &self.rule(), &self.account)
        {
            Ok(_) => Ok(()),
            Err(Ok(error)) => Err(error.get_code()),
            Err(Err(other)) => panic!("expected a contract error, got {other:?}"),
        }
    }

    pub fn pay(&self, to: &Address, amount: i128) -> Result<(), u32> {
        self.enforce(
            &self.transfer(to, amount),
            &vec![&self.env, self.agent.clone()],
        )
    }

    pub fn advance(&self, seconds: u64) {
        self.env
            .ledger()
            .set_timestamp(self.env.ledger().timestamp() + seconds);
    }

    pub fn spent(&self) -> i128 {
        self.policy
            .get_agent(&self.account, &RULE_ID)
            .spent_in_window
    }
}
