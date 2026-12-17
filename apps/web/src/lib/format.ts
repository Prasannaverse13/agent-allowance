import { formatUsdc } from "@agent-allowance/core";

export const usdc = (units: string) => `${formatUsdc(units)} USDC`;
export const short = (address: string) => `${address.slice(0, 5)}…${address.slice(-5)}`;
export const time = (ms: number) => new Date(ms).toLocaleTimeString();

export function timeLeft(expiresAt: number, now: number): string {
  const seconds = expiresAt - Math.floor(now / 1000);
  if (seconds <= 0) return "Expired";
  const [d, h, m] = [Math.floor(seconds / 86_400), Math.floor((seconds % 86_400) / 3600), Math.floor((seconds % 3600) / 60)];
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${seconds % 60}s`;
}
