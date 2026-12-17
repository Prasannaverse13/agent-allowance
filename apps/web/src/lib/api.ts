import type { AccountView, AgentView, FeedItem, Stats } from "@agent-allowance/core";
import { API_URL, PAID_API_URL } from "./config";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  account: (id: string) => getJson<AccountView>(`${API_URL}/accounts/${id}`),
  agent: (id: string) => getJson<AgentView>(`${API_URL}/agents/${encodeURIComponent(id)}`),
  payments: (account: string) => getJson<FeedItem[]>(`${API_URL}/payments?account=${account}`),
  stats: (account: string) => getJson<Stats>(`${API_URL}/stats?account=${account}`),
  stream: (account: string) => new EventSource(`${API_URL}/stream?account=${account}`),
};

export interface Seller {
  payTo: string;
  paths: string[];
}

/** Addresses the demo API asks to be paid at, so the owner can pick them for the allowlist. */
export async function demoSellers(): Promise<Seller[]> {
  const { routes } = await getJson<{ routes: { path: string; payTo: string }[] }>(PAID_API_URL);
  const sellers = new Map<string, string[]>();
  for (const { path, payTo } of routes) sellers.set(payTo, [...(sellers.get(payTo) ?? []), path]);
  return [...sellers].map(([payTo, paths]) => ({ payTo, paths }));
}
