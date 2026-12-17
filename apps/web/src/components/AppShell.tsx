"use client";
import { useState, type ReactNode } from "react";
import { useAccount, type AccountData } from "@/hooks/useAccount";
import { useOwner } from "@/hooks/useOwner";
import { ConnectDialog } from "./ConnectDialog";
import { Header } from "./Header";
import { Landing } from "./Landing";
import { ErrorText, Spinner } from "./ui";

export type LoadedAccount = AccountData & { account: NonNullable<AccountData["account"]> };

/** Header and connection gate shared by every page. `children` renders once an account is loaded. */
export function AppShell({ children }: { children: (data: LoadedAccount) => ReactNode }) {
  const { owner, restoring } = useOwner();
  const [connecting, setConnecting] = useState(false);
  return (
    <div className="mx-auto max-w-[84rem] px-4 sm:px-8">
      <Header onConnect={() => setConnecting(true)} />
      <main className="pb-20">
        {restoring ? <Loading /> : owner
          ? <Connected key={owner.accountId} accountId={owner.accountId}>{children}</Connected>
          : <Landing onConnect={() => setConnecting(true)} />}
      </main>
      <ConnectDialog open={connecting && !owner} onClose={() => setConnecting(false)} />
    </div>
  );
}

const Loading = () => <p className="flex items-center justify-center gap-3 py-40 text-copy"><Spinner /> Loading</p>;

function Connected({ accountId, children }: { accountId: string; children: (data: LoadedAccount) => ReactNode }) {
  const data = useAccount(accountId);
  if (!data.account) {
    if (!data.error) return <Loading />;
    return <div className="py-20"><ErrorText>{data.error}. Is the API running? Start it with pnpm demo:start.</ErrorText></div>;
  }
  return <><ErrorText>{data.error}</ErrorText>{children({ ...data, account: data.account })}</>;
}
