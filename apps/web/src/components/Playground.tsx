"use client";
import { AnimatePresence, motion, useAnimate, useInView, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentCard } from "./AgentCard";
import { Button } from "./ui";

/** Amounts in cents, so the demo never shows floating point dust. */
const CAP = 100;
const PER_TX = 50;
const OFFERS = [
  { id: "weather", label: "Weather", cents: 1, known: true },
  { id: "news", label: "News summary", cents: 5, known: true },
  { id: "dataset", label: "Dataset", cents: 45, known: true },
  { id: "report", label: "Premium report", cents: 200, known: true },
  { id: "rogue", label: "Unknown seller", cents: 1, known: false },
];
type Offer = (typeof OFFERS)[number];
interface Try {
  key: number;
  label: string;
  cents: number;
  refusal: string | null;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Same order as `evaluate` in contracts/agent_policy/src/lib.rs. */
function refusalFor(offer: Offer, spent: number): string | null {
  if (!offer.known) return "Seller not approved";
  if (offer.cents > PER_TX) return "Over 0.50 a payment";
  if (spent + offer.cents > CAP) return "Daily cap reached";
  return null;
}

/** Visitors play the agent and try to overspend. Local only: it talks to no network. */
export function Playground() {
  const [spent, setSpent] = useState(0);
  const [tries, setTries] = useState<Try[]>([]);
  const [flying, setFlying] = useState<Try | null>(null);
  const [card, animate] = useAnimate<HTMLDivElement>();
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { once: true, amount: 0.5 });
  const still = useReducedMotion();
  const key = useRef(0);
  const busy = flying !== null;

  const send = useCallback(async (offer: Offer, spentNow: number) => {
    const attempt: Try = {
      key: ++key.current, label: offer.label, cents: offer.cents, refusal: refusalFor(offer, spentNow),
    };
    setFlying(attempt);
    if (!still) await wait(380); // The coin reaches the card.
    setTries((list) => [attempt, ...list].slice(0, 5));
    if (!attempt.refusal) setSpent(spentNow + attempt.cents);
    if (!still) {
      if (attempt.refusal) await animate(card.current, { x: [0, 12, -9, 6, -3, 0] }, { duration: 0.4 });
      else await wait(220);
    }
    setFlying(null);
  }, [animate, card, still]);

  // Show what it does once, then hand over.
  useEffect(() => {
    if (!inView) return;
    const timer = setTimeout(async () => {
      await send(OFFERS[1]!, 0);
      await wait(350);
      await send(OFFERS[3]!, OFFERS[1]!.cents);
    }, 500);
    return () => clearTimeout(timer);
  }, [inView, send]);

  return (
    <div ref={root} className="grid items-center gap-8 rounded-[2rem] border-2 border-ink bg-floor p-6 sm:p-10 lg:grid-cols-[15rem_minmax(0,1fr)_17rem]">
      <div>
        <h2 className="text-2xl leading-tight font-semibold">You are the agent. Try to overspend.</h2>
        <div className="mt-4 flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
          {OFFERS.map((offer) => (
            <button
              key={offer.id} type="button" disabled={busy} onClick={() => send(offer, spent)}
              className="flex items-center justify-between gap-4 rounded-full border-2 border-ink bg-paper px-4 py-2 font-medium transition-[background-color,color,transform] duration-150 hover:bg-ink hover:text-paper active:scale-[0.97]"
            >
              <span>{offer.label}</span><span className="tabular-nums">{dollars(offer.cents)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-[27rem]">
        <AnimatePresence>
          {flying && !still && <Coin key={flying.key} attempt={flying} />}
        </AnimatePresence>
        <div ref={card}>
          <AgentCard face={{ title: "Research bot", paint: 0, remaining: (CAP - spent) / 100, cap: CAP / 100, perTxMax: "0.50", expires: "7d left" }} />
        </div>
      </div>

      <div className="receipt min-h-80 bg-paper px-5 pt-5 pb-9 font-mono text-[0.9375rem]">
        <ul aria-live="polite">
          <AnimatePresence initial={false} mode="popLayout">
            {tries.map((t) => (
              <motion.li
                key={t.key} layout="position" initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 28 }} className="border-b border-dashed border-rule py-2"
              >
                <div className="flex justify-between">
                  <span>{t.label}</span><span className={t.refusal ? "text-blocked line-through" : ""}>{dollars(t.cents)}</span>
                </div>
                <span className={`text-[0.8125rem] font-semibold ${t.refusal ? "text-blocked" : "text-paid"}`}>{t.refusal ?? "Paid"}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {tries.length > 0 && (
          <Button className="mt-4 font-sans" disabled={busy} onClick={() => { setSpent(0); setTries([]); }}>Start a new day</Button>
        )}
      </div>
    </div>
  );
}

/** Goes into the card if the payment is allowed. Bounces off and falls if it is not. */
function Coin({ attempt }: { attempt: Try }) {
  const refused = attempt.refusal !== null;
  return (
    <motion.span
      aria-hidden
      className="absolute top-1/2 left-0 z-10 -mt-7 flex size-14 items-center justify-center rounded-full border-2 border-ink bg-paper font-bold tabular-nums"
      initial={{ x: -150, scale: 0.7, opacity: 0 }}
      animate={refused
        ? { x: [-150, -22, -120], y: [0, 0, 190], rotate: [0, 0, -130], scale: [0.7, 1, 1], opacity: [0, 1, 0] }
        : { x: [-150, 10, 70], scale: [0.7, 1, 0.3], opacity: [0, 1, 0] }}
      transition={{ duration: refused ? 0.95 : 0.6, times: refused ? [0, 0.4, 1] : [0, 0.65, 1], ease: "easeOut" }}
    >
      {dollars(attempt.cents)}
    </motion.span>
  );
}
