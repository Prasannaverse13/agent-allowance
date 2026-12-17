"use client";
import { Scissors } from "lucide-react";
import { useCallback, useState } from "react";
import type { AgentView } from "@agent-allowance/core";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { Button, Dialog, ErrorText, Spinner } from "./ui";

/** Revoking cannot be undone, so it asks once. */
export function RevokeButton({ agent, refresh }: { agent: AgentView; refresh: () => Promise<void> }) {
  const { owner } = useOwner();
  const [asking, setAsking] = useState(false);
  const { run, pending, error } = useAction(useCallback(async () => {
    await owner!.revokeAgent(agent.ruleId);
    setAsking(false);
    await refresh();
  }, [owner, agent.ruleId, refresh]));
  if (agent.revoked) return null;
  return (
    <>
      <Button tone="danger" onClick={() => setAsking(true)}><Scissors size={18} /> Revoke</Button>
      <Dialog open={asking} onClose={() => setAsking(false)} title={`Cut up agent ${agent.ruleId}'s card?`}>
        <p className="text-lg">Its next payment will be blocked. This is final: to bring the agent back, you give it a new card.</p>
        <div className="my-4"><ErrorText>{error}</ErrorText></div>
        <div className="flex flex-wrap gap-3">
          <Button tone="danger" onClick={() => run()} disabled={pending}>
            {pending ? <><Spinner /> Revoking</> : <><Scissors size={18} /> Revoke agent</>}
          </Button>
          <Button onClick={() => setAsking(false)} disabled={pending}>Keep it</Button>
        </div>
      </Dialog>
    </>
  );
}
