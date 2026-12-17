use soroban_sdk::contracterror;

/// Codes start at 4000 so they cannot be confused with OpenZeppelin account (3000s) or token errors
/// when they show up in a nested failure.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AgentPolicyError {
    // Refused payments
    AgentRevoked = 4000,
    AccountPaused = 4001,
    AgentExpired = 4002,
    PayeeNotAllowed = 4003,
    PerTxMaxExceeded = 4004,
    DailyCapExceeded = 4005,
    InvalidAmount = 4006,
    OnlyTransferAllowed = 4007,
    AgentSignatureMissing = 4008,
    // Refused configuration
    NotInstalled = 4020,
    AlreadyInstalled = 4021,
    RuleNotScopedToToken = 4022,
    ExactlyOneSignerRequired = 4023,
    InvalidLimits = 4024,
    InvalidPayees = 4025,
    InvalidExpiry = 4026,
}
