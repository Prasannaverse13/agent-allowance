"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AgentDetail } from "@/components/AgentDetail";
import { Shell } from "@/components/Shell";

export default function AgentPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  return (
    <Shell>
      {(data) => {
        const agent = data.account.agents.find((a) => a.id === id);
        return (
          <>
            <Link href="/" className="underline">All agents</Link>
            {agent ? <AgentDetail agent={agent} data={data} /> : <p>This account has no such agent.</p>}
          </>
        );
      }}
    </Shell>
  );
}
