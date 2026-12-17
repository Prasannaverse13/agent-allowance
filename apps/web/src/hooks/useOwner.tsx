"use client";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { DemoOwner, PasskeyOwner, type Owner } from "@/lib/owner";

interface OwnerState {
  owner: Owner | null;
  /** True until the previous session has been restored or ruled out. */
  restoring: boolean;
  createPasskeyAccount: () => Promise<void>;
  connectPasskey: () => Promise<void>;
  connectDemo: () => Promise<void>;
  disconnect: () => Promise<void>;
}

const OwnerContext = createContext<OwnerState | null>(null);
const LAST_KIND = "agent-allowance.owner";

export function OwnerProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [restoring, setRestoring] = useState(true);

  const activate = useCallback((next: Owner | null, missing: string) => {
    if (!next) throw new Error(missing);
    localStorage.setItem(LAST_KIND, next.kind);
    setOwner(next);
  }, []);

  useEffect(() => {
    const kind = localStorage.getItem(LAST_KIND);
    const restore = kind === "passkey" ? PasskeyOwner.connect(false) : kind === "demo" ? DemoOwner.connect() : Promise.resolve(null);
    restore.then(setOwner, () => setOwner(null)).finally(() => setRestoring(false));
  }, []);

  const value: OwnerState = {
    owner,
    restoring,
    createPasskeyAccount: async () => activate(await PasskeyOwner.create(), "No account was created"),
    connectPasskey: async () => activate(await PasskeyOwner.connect(true), "No account found for this passkey"),
    connectDemo: async () => activate(await DemoOwner.connect(), "No demo account. Run pnpm demo:setup first."),
    disconnect: async () => {
      await owner?.disconnect();
      localStorage.removeItem(LAST_KIND);
      setOwner(null);
    },
  };
  return <OwnerContext value={value}>{children}</OwnerContext>;
}

export function useOwner(): OwnerState {
  const value = use(OwnerContext);
  if (!value) throw new Error("useOwner needs OwnerProvider");
  return value;
}
