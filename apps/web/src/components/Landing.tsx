"use client";
import { motion, useInView } from "motion/react";
import { useRef, type ReactNode } from "react";
import { TESTNET } from "@agent-allowance/core";
import { useAction } from "@/hooks/useAction";
import { useOwner } from "@/hooks/useOwner";
import { AgentCard } from "./AgentCard";
import { Playground } from "./Playground";
import { Button, ErrorText, ExternalLink } from "./ui";

/** Real testnet transactions from one run of `pnpm demo`. Also listed in the README. */
const PROOF = {
  paid: "2bbee653254f44cdfc043370325ca15e623b19e89cd8f4f01390e2e3c8c61339",
  refused: "08b446d6debf72ab3fe425cc9aacd3ea3c113716c1981477c6a0efe8c5780529",
  revoked: "3a23f31c7be4a03a94adbddba3b79fff4419c46d9dcd8d9d6a24182d8a8056dd",
};

export function Landing({ onConnect }: { onConnect: () => void }) {
  const demo = useAction(useOwner().connectDemo);
  return (
    <>
      <section className="pt-10 pb-14 sm:pt-16">
        <h1 className="text-[clamp(3.1rem,11.5vw,10rem)] leading-[0.86] font-bold tracking-[-0.035em]">
          {["Give your agent", "an allowance."].map((line, i) => (
            <span key={line} className="-mb-[0.08em] block overflow-hidden pb-[0.16em]">
              <motion.span
                className="block" initial={{ y: "115%" }} animate={{ y: 0 }}
                transition={{ duration: 0.7, delay: i * 0.09, ease: [0.19, 1, 0.22, 1] }}
              >{line}</motion.span>
            </span>
          ))}
        </h1>
        <motion.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.5 }}
          className="mt-7 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between"
        >
          <p className="max-w-xl text-xl leading-snug sm:text-2xl">
            Your AI agent gets its own key to pay for APIs in USDC. A contract on Stellar decides what it may spend. Your own keys stay with you.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button tone="cta" size="lg" onClick={onConnect}>Get started</Button>
            <Button size="lg" onClick={() => demo.run()} disabled={demo.pending}>See the demo account</Button>
          </div>
        </motion.div>
        <div className="mt-3"><ErrorText>{demo.error}</ErrorText></div>
      </section>

      <Playground />

      <section className="py-24 sm:py-32">
        <p className="max-w-5xl text-[clamp(1.9rem,4.6vw,3.75rem)] leading-[1.22] font-semibold tracking-tight text-balance">
          This agent may spend <Rule paint="bg-paint-sky" after=",">1 USDC a day</Rule> at most <Rule paint="bg-paint-tangerine" after=",">0.50 at a time</Rule> only at <Rule paint="bg-paint-mint" after=",">two sellers</Rule> until <Rule paint="bg-paint-bubble" after=".">Friday</Rule>
        </p>
        <p className="mt-7 max-w-xl text-lg text-copy">
          That sentence is the whole setup. The contract checks it on every payment, so it holds even if the agent loops, gets tricked by a prompt, or leaks its key.
        </p>
      </section>

      <section className="border-t-2 border-ink py-14">
        <h2 className="text-[clamp(2.25rem,5vw,4rem)] leading-none font-bold tracking-tight">We tried to cheat. See for yourself.</h2>
        <ul className="mt-8 divide-y-2 divide-floor text-lg">
          <Proof hash={PROOF.paid} result="Paid" tone="text-paid">An agent with limits buys a weather report for 0.01 USDC.</Proof>
          <Proof hash={PROOF.refused} result="Refused by the network" tone="text-blocked">The same agent sends 2 USDC straight to the network and skips all our checks.</Proof>
          <Proof hash={PROOF.revoked} result="Revoked" tone="text-ink">The owner cuts the agent off.</Proof>
        </ul>
      </section>

      <Closing onConnect={onConnect} />
    </>
  );
}

/** One limit inside the policy sentence, marked as it scrolls into view. */
function Rule({ paint, after, children }: { paint: string; after: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 1 });
  return (
    <span className="whitespace-nowrap">
      <span ref={ref} className="relative inline-block px-[0.28em]">
        <motion.span
          aria-hidden className={`absolute inset-x-0 inset-y-[0.04em] origin-left rounded-[0.3em] border-2 border-ink ${paint}`}
          initial={{ scaleX: 0 }} animate={{ scaleX: seen ? 1 : 0 }} transition={{ duration: 0.5, ease: [0.19, 1, 0.22, 1] }}
        />
        <span className="relative">{children}</span>
      </span>{after}
    </span>
  );
}

function Proof({ hash, result, tone, children }: { hash: string; result: string; tone: string; children: ReactNode }) {
  return (
    <li className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[1fr_15rem_7rem] sm:items-baseline">
      <span>{children}</span>
      <span className={`font-semibold ${tone}`}>{result}</span>
      <ExternalLink href={TESTNET.explorerTx(hash)} className="font-mono text-base">{hash.slice(0, 8)}</ExternalLink>
    </li>
  );
}

function Closing({ onConnect }: { onConnect: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.7 });
  return (
    <section ref={ref} className="grid items-center gap-12 overflow-x-clip border-t-2 border-ink py-20 lg:grid-cols-2">
      <div>
        <h2 className="text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.92] font-bold tracking-tight">Changed your mind? Cut it up.</h2>
        <p className="mt-5 max-w-md text-lg text-copy">
          Revoking blocks the agent&apos;s next payment. Your money never moved, so there is nothing to get back.
        </p>
        <Button tone="cta" size="lg" className="mt-7" onClick={onConnect}>Get started</Button>
      </div>
      <div className="mx-auto w-full max-w-md px-4">
        <AgentCard
          condition={seen ? "cut" : "ok"} vivid
          face={{ title: "Shopping bot", paint: 1, remaining: 0.62, cap: 1, perTxMax: "0.25", expires: "2d left" }}
        />
      </div>
    </section>
  );
}
