"use client";
import { useCallback, useState } from "react";

/** Runs an async action and tracks whether it is pending and how it failed. */
export function useAction<Args extends unknown[]>(action: (...args: Args) => Promise<void>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (...args: Args) => {
    setPending(true);
    setError(null);
    try {
      await action(...args);
    } catch (e) {
      setError(e instanceof Error ? e.message.split("\n")[0]! : String(e));
    } finally {
      setPending(false);
    }
  }, [action]);
  return { run, pending, error };
}
