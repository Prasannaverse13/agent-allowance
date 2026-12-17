"use client";
import { ArrowUpRight } from "lucide-react";
import { useSyncExternalStore } from "react";
import { approvals } from "@/lib/popup";
import { Button, Dialog } from "./ui";

/** Asks for the click that lets a pop-up wallet open. See lib/popup.ts. */
export function ApprovalDialog() {
  const approval = useSyncExternalStore(approvals.subscribe, approvals.current, () => null);
  return (
    <Dialog open={approval !== null} onClose={() => approval?.cancel()} title="Ready to sign">
      {approval && (
        <>
          <p className="mb-5 text-lg">The transaction is ready. Approve it in {approval.walletName} to finish.</p>
          <div className="flex flex-wrap gap-3">
            <Button tone="cta" size="lg" autoFocus onClick={approval.approve}>Open {approval.walletName} <ArrowUpRight size={20} /></Button>
            <Button size="lg" onClick={approval.cancel}>Cancel</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
