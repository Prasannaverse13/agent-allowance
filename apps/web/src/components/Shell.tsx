"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useAccount, type AccountData } from "@/hooks/useAccount";
import { useOwner } from "@/hooks/useOwner";
import { ConnectPanel } from "./ConnectPanel";
import { Button, ErrorText } from "./ui";

/** Header and connection gate shared by every page. `children` renders once an account is loaded. */
export function Shell({ children }: { children: (data: AccountData & { account: NonNullable<AccountData["account"]> }) => ReactNode }) {
  const { owner, restoring, disconnect } = useOwner();
  const router = useRouter();
  const leave = async () => {
    await disconnect();
    router.push("/"); // The current page may belong to an agent of the account just left.
  };
  return (
    <main className="mx-auto max-w-4xl p-5">
      <header className="flex items-center justify-between pb-4">
        <h1 className="text-xl font-bold"><Link href="/">AgentAllowance</Link></h1>
        <span className="flex items-center gap-3 text-sm">Testnet only{owner && <Button onClick={leave}>Disconnect</Button>}</span>
      </header>
      {restoring ? <p>Loading…</p> : owner ? <Connected key={owner.accountId} accountId={owner.accountId}>{children}</Connected> : <ConnectPanel />}
    </main>
  );
}

function Connected({ accountId, children }: { accountId: string; children: Parameters<typeof Shell>[0]["children"] }) {
  const data = useAccount(accountId);
  if (!data.account) return data.error ? <ErrorText>{data.error}. Is the API running? Start it with pnpm demo:start.</ErrorText> : <p>Loading account…</p>;
  return <><ErrorText>{data.error}</ErrorText>{children({ ...data, account: data.account })}</>;
}
