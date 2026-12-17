"use client";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { Button, ErrorText, Section } from "./ui";

export function ConnectPanel() {
  const { createPasskeyAccount, connectPasskey, connectDemo } = useOwner();
  const create = useAction(createPasskeyAccount);
  const connect = useAction(connectPasskey);
  const demo = useAction(connectDemo);
  const pending = create.pending || connect.pending || demo.pending;
  return (
    <Section title="Connect your account">
      <p>Your account is a smart contract on Stellar testnet. A passkey on this device controls it.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => create.run()} disabled={pending}>{create.pending ? "Creating account…" : "Create account with passkey"}</Button>
        <Button onClick={() => connect.run()} disabled={pending}>{connect.pending ? "Connecting…" : "Use existing passkey"}</Button>
        <Button onClick={() => demo.run()} disabled={pending}>Open demo account</Button>
      </div>
      <p className="text-sm text-neutral-600">
        The demo account is the one made by <code>pnpm demo:setup</code>. Its owner key is in your local .env file, not in a passkey.
      </p>
      <ErrorText>{create.error ?? connect.error ?? demo.error}</ErrorText>
    </Section>
  );
}
