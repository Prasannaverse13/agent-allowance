"use client";
import { Check, Copy } from "lucide-react";
import { useCallback, useState } from "react";
import { useAction } from "@/hooks/useAction";
import { CIRCLE_FAUCET_URL } from "@/lib/config";
import { postJson } from "@/lib/owner";
import { Button, Dialog, ErrorText, ExternalLink, Spinner } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  accountId: string;
  refresh: () => Promise<void>;
}

export function FundDialog({ open, onClose, accountId, refresh }: Props) {
  const [copied, setCopied] = useState(false);
  const { run, pending, error } = useAction(useCallback(async () => {
    await postJson("/api/fund", { accountId });
    await refresh();
    onClose();
  }, [accountId, refresh, onClose]));
  const copy = async () => {
    await navigator.clipboard.writeText(accountId);
    setCopied(true);
  };
  return (
    <Dialog open={open} onClose={onClose} title="Add funds">
      <p className="mb-5">Testnet USDC is free and has no value. The quick way sends 2 USDC from the demo treasury on this computer.</p>
      <Button tone="cta" size="lg" className="w-full" onClick={() => run()} disabled={pending}>
        {pending ? <><Spinner /> Sending</> : "Get 2 test USDC"}
      </Button>
      <div className="mt-3"><ErrorText>{error}</ErrorText></div>
      <div className="mt-6 border-t-2 border-floor pt-5">
        <h3 className="font-semibold">Or send it yourself</h3>
        <p className="mt-1 text-copy">
          Get USDC on Stellar Testnet from the <ExternalLink href={CIRCLE_FAUCET_URL}>Circle faucet</ExternalLink>, then transfer it to this address.
        </p>
        <p className="mt-3 rounded-xl bg-floor p-3 font-mono text-sm break-all">{accountId}</p>
        <Button className="mt-3" onClick={copy}>{copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Copied" : "Copy address"}</Button>
      </div>
    </Dialog>
  );
}
