import deployment from "../../../../deployments/testnet.json";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4022";
export const PAID_API_URL = process.env.NEXT_PUBLIC_PAID_API_URL ?? "http://localhost:4021";
export const POLICY_ID = deployment.agentPolicy.contractId;
export const CIRCLE_FAUCET_URL = "https://faucet.circle.com";
