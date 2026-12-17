"use client";
import { useCallback, useEffect, useState } from "react";
import type { AccountView, FeedItem, Stats } from "@agent-allowance/core";
import { api } from "@/lib/api";

export interface AccountData {
  account: AccountView | null;
  feed: FeedItem[];
  stats: Stats | null;
  live: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const MAX_ITEMS = 200;

/** Account, agents and feed of one smart account, kept up to date by the live stream. */
export function useAccount(accountId: string): AccountData {
  const [account, setAccount] = useState<AccountView | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [nextAccount, nextStats] = await Promise.all([api.account(accountId), api.stats(accountId)]);
      setAccount(nextAccount);
      setStats(nextStats);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [accountId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Events come in bursts. Read the contract once per burst.
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    };
    const stream = api.stream(accountId);
    stream.onopen = () => {
      setLive(true);
      // Also runs after a reconnect, to pick up what was missed.
      api.payments(accountId).then(setFeed, () => {});
      refreshSoon();
    };
    stream.onerror = () => setLive(false);
    stream.addEventListener("feed", (event) => {
      const item: FeedItem = JSON.parse(event.data);
      setFeed((items) => [item, ...items.filter((i) => i.id !== item.id)].sort((a, b) => b.at - a.at).slice(0, MAX_ITEMS));
      refreshSoon();
    });
    stream.addEventListener("account", refreshSoon);
    void refresh();
    return () => {
      clearTimeout(timer);
      stream.close();
    };
  }, [accountId, refresh]);

  return { account, feed, stats, live, error, refresh };
}
