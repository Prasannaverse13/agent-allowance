"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AgentPage } from "@/components/AgentPage";
import { AppShell } from "@/components/AppShell";

export default function Page() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  return (
    <AppShell>
      {(data) => {
        const agent = data.account.agents.find((a) => a.id === id);
        return agent ? <AgentPage agent={agent} data={data} /> : (
          <p className="py-20 text-xl">This account has no such agent. <Link href="/" className="underline underline-offset-4">See all agents</Link></p>
        );
      }}
    </AppShell>
  );
}
