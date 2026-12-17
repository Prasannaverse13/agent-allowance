"use client";
import { ArrowLeft, Fingerprint, KeyRound, TestTubeDiagonal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { listWallets, type WalletOption } from "@/lib/wallets";
import { Dialog, ErrorText, Spinner } from "./ui";

/** What the person is waiting for, and why. */
interface Waiting {
  icon: ReactNode;
  title: string;
  detail: string;
}

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} title="Connect"><Options /></Dialog>;
}

function Options() {
  const { createPasskeyAccount, connectPasskey, connectWallet, connectDemo } = useOwner();
  const [wallets, setWallets] = useState<WalletOption[] | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  useEffect(() => { listWallets().then(setWallets, () => setWallets([])); }, []);

  const { run, error } = useAction(useCallback(async (start: () => Promise<void>) => {
    try { await start(); } finally { setWaiting(null); }
  }, []));

  const passkey = (create: boolean) => {
    setWaiting({
      icon: <Fingerprint size={44} />, title: "Follow your device's prompt",
      detail: create ? "Then we create your account on testnet. It takes about ten seconds." : "Choose the passkey you used before.",
    });
    void run(create ? createPasskeyAccount : connectPasskey);
  };
  const wallet = ({ id, name, icon }: WalletOption) => {
    const view = (title: string, detail: string) => setWaiting({ icon: <WalletIcon src={icon} size={44} />, title, detail });
    void run(() => connectWallet(id, (stage) => stage === "connecting"
      ? view(`Open ${name}`, "Approve the connection there.")
      : view("Create your account", `First time here. Approve one transaction in ${name} to create your smart account on testnet.`)));
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {waiting ? (
        <motion.div key="waiting" role="status" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="relative flex size-24 items-center justify-center">{waiting.icon}<span className="absolute inset-0 animate-spin rounded-full border-4 border-floor border-t-ink" /></span>
          <p className="text-2xl font-semibold">{waiting.title}</p>
          <p className="max-w-xs text-copy">{waiting.detail}</p>
          <button type="button" onClick={() => setWaiting(null)} className="mt-2 flex items-center gap-1.5 underline underline-offset-4"><ArrowLeft size={16} /> Back</button>
        </motion.div>
      ) : (
        <motion.div key="options" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.16 }} className="space-y-5">
          <ErrorText>{error}</ErrorText>
          <div>
            <Row icon={<Fingerprint />} title="Create account with passkey" note="Fingerprint, face or PIN. Nothing to install." onClick={() => passkey(true)} cta />
            <button type="button" onClick={() => passkey(false)} className="mt-3 flex items-center gap-2 underline underline-offset-4"><KeyRound size={16} /> Use existing passkey</button>
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Or use a Stellar wallet</h3>
            <div className="divide-y-2 divide-floor overflow-hidden rounded-2xl border-2 border-ink">
              {wallets === null ? <p className="flex items-center gap-2 p-4"><Spinner /> Looking for wallets</p> : wallets.map((w) => w.available ? (
                <button key={w.id} type="button" onClick={() => wallet(w)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-floor">
                  <WalletIcon src={w.icon} /><span className="grow font-medium">{w.name}</span>
                  <span className="text-sm text-copy">{w.popup ? "Opens a window" : "Installed"}</span>
                </button>
              ) : (
                <a key={w.id} href={w.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 text-copy hover:bg-floor">
                  <span className="opacity-60 grayscale"><WalletIcon src={w.icon} /></span><span className="grow">{w.name}</span><span className="text-sm underline underline-offset-4">Install</span>
                </a>
              ))}
            </div>
          </div>
          <Row icon={<TestTubeDiagonal />} title="Open demo account" note="Made by pnpm demo:setup on this computer." onClick={() => { void run(connectDemo); }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Row({ icon, title, note, onClick, cta }: { icon: ReactNode; title: string; note: string; onClick: () => void; cta?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-4 rounded-2xl border-2 border-ink p-4 text-left transition-[background-color,transform] duration-150 active:scale-[0.98] ${cta ? "bg-cta hover:bg-[#ffc400]" : "hover:bg-floor"}`}>
      {icon}<span><span className="block text-lg leading-tight font-semibold">{title}</span><span className={`block text-sm ${cta ? "" : "text-copy"}`}>{note}</span></span>
    </button>
  );
}

// Icons come from the wallet kit's own server, at sizes next/image cannot know in advance.
function WalletIcon({ src, size = 28 }: { src: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} className="rounded-lg" />;
}
