"use client";
import { useCallback, useState } from "react";
import type { AgentView } from "@agent-allowance/core";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { Button, ErrorText } from "./ui";

export function RevokeButton({ agent, refresh }: { agent: AgentView; refresh: () => Promise<void> }) {
  const { owner } = useOwner();
  const [confirmed, setConfirmed] = useState(false);
  const { run, pending, error } = useAction(useCallback(async () => {
    await owner!.revokeAgent(agent.ruleId);
    setConfirmed(true);
    await refresh();
  }, [owner, agent.ruleId, refresh]));
  if (agent.revoked || confirmed) return <span className="text-red-700">Revoked</span>;
  return (
    <span className="flex items-center gap-2">
      <ErrorText>{error}</ErrorText>
      <Button tone="danger" onClick={() => run()} disabled={pending || !owner}>{pending ? "Revoking…" : "Revoke"}</Button>
    </span>
  );
}
