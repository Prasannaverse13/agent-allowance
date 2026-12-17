"use client";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { DemoOwner, PasskeyOwner, WalletOwner, type Owner, type WalletStage } from "@/lib/owner";

interface OwnerState {
  owner: Owner | null;
  /** True until the previous session has been restored or ruled out. */
  restoring: boolean;
  createPasskeyAccount: () => Promise<void>;
  connectPasskey: () => Promise<void>;
  connectWallet: (walletId: string, onStage: (stage: WalletStage) => void) => Promise<void>;
  connectDemo: () => Promise<void>;
  disconnect: () => Promise<void>;
}

type Session = { kind: "passkey" | "demo" } | { kind: "wallet"; walletId: string; address: string };

const OwnerContext = createContext<OwnerState | null>(null);
const SESSION = "agent-allowance.session";

function readSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION) ?? "null");
  } catch {
    return null;
  }
}

/** Never opens a wallet or a passkey prompt. */
async function restore(session: Session | null): Promise<Owner | null> {
  switch (session?.kind) {
    case "passkey": return PasskeyOwner.connect(false);
    case "demo": return DemoOwner.connect();
    case "wallet": return WalletOwner.restore(session.walletId, session.address);
    default: return null;
  }
}

export function OwnerProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [restoring, setRestoring] = useState(true);

  const activate = useCallback((next: Owner | null, missing: string) => {
    if (!next) throw new Error(missing);
    const session: Session = next instanceof WalletOwner
      ? { kind: "wallet", walletId: next.walletId, address: next.walletAddress }
      : { kind: next.kind as "passkey" | "demo" };
    localStorage.setItem(SESSION, JSON.stringify(session));
    setOwner(next);
  }, []);

  useEffect(() => {
    restore(readSession()).then(setOwner, () => setOwner(null)).finally(() => setRestoring(false));
  }, []);

  const value: OwnerState = {
    owner,
    restoring,
    createPasskeyAccount: async () => activate(await PasskeyOwner.create(), "No account was created"),
    connectPasskey: async () => activate(await PasskeyOwner.connect(true), "No account found for this passkey"),
    connectWallet: async (id, onStage) => activate(await WalletOwner.connect(id, onStage), "No wallet connected"),
    connectDemo: async () => activate(await DemoOwner.connect(), "No demo account. Run pnpm demo:setup first."),
    disconnect: async () => {
      await owner?.disconnect();
      localStorage.removeItem(SESSION);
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
