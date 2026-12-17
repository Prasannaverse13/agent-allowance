"use client";
import { Snowflake } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AnimatedNumber } from "./AnimatedNumber";

const PAINTS = ["bg-paint-sky", "bg-paint-tangerine", "bg-paint-mint", "bg-paint-bubble"];

export interface CardFace {
  title: string;
  /** Picks the colour, so an agent keeps it everywhere. */
  paint: number;
  remaining: number;
  cap: number;
  perTxMax: string;
  expires: string;
}

export type CardCondition = "ok" | "frozen" | "cut";

/** Torn edge from top to bottom, as points in percent. Both halves share it. */
const TEAR = [[64, 0], [58, 12], [63, 24], [55, 37], [60, 50], [52, 63], [57, 76], [49, 88], [53, 100]] as const;
const points = (list: readonly (readonly [number, number])[]) => `polygon(${list.map(([x, y]) => `${x}% ${y}%`).join(",")})`;
const LEFT = points([[0, 0], ...TEAR, [0, 100]]);
const RIGHT = points([[100, 0], ...TEAR, [100, 100]]);

/**
 * An agent's allowance as a payment card. Freezes when paused and comes apart when
 * revoked. A cut card turns grey, unless it is `vivid`.
 */
export function AgentCard({ face, condition = "ok", vivid }: { face: CardFace; condition?: CardCondition; vivid?: boolean }) {
  const cut = condition === "cut";
  return (
    <div className="@container relative aspect-[1.586] w-full">
      {cut ? (
        <>
          <motion.div
            className="absolute inset-0" style={{ clipPath: LEFT }}
            initial={{ x: 0, rotate: 0 }} animate={{ x: "-0.5%", rotate: -2.5 }} transition={{ type: "spring", stiffness: 120, damping: 11 }}
          ><Face face={face} dull={!vivid} /></motion.div>
          <motion.div
            aria-hidden className="absolute inset-0" style={{ clipPath: RIGHT }}
            initial={{ x: 0, rotate: 0 }} animate={{ x: "2%", y: "1.5%", rotate: 4 }} transition={{ type: "spring", stiffness: 120, damping: 9 }}
          ><Face face={face} dull={!vivid} /></motion.div>
        </>
      ) : <Face face={face} chip={condition !== "frozen"} />}
      <AnimatePresence>
        {condition === "frozen" && (
          <motion.div
            initial={{ opacity: 0, clipPath: "inset(0 100% 0 0)" }} animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}
            className="frost absolute inset-0 rounded-card backdrop-grayscale"
          ><span className="absolute top-[5cqw] right-[5cqw] flex items-center gap-2 rounded-full border-2 border-ink bg-paper px-3.5 py-1 font-semibold"><Snowflake size={18} /> Paused</span></motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Face({ face, dull, chip = true }: { face: CardFace; dull?: boolean; chip?: boolean }) {
  const left = face.cap > 0 ? Math.max(0, Math.min(1, face.remaining / face.cap)) : 0;
  return (
    <div className={`absolute inset-0 flex flex-col justify-between rounded-card border-2 border-ink p-[6cqw] transition-[filter] duration-500 ${PAINTS[face.paint % PAINTS.length]} ${dull ? "grayscale" : ""}`}>
      <div className="flex items-start justify-between">
        <span className="truncate text-[6.2cqw] leading-tight font-semibold">{face.title}</span>
        {chip && <Chip />}
      </div>
      <div>
        <p className="flex items-baseline gap-[2cqw] leading-none">
          <span className="text-[17cqw] font-bold tracking-tight tabular-nums"><AnimatedNumber value={face.remaining} /></span>
          <span className="text-[5.2cqw] font-medium">USDC left</span>
        </p>
        <div className="mt-[3.5cqw] h-[4cqw] overflow-hidden rounded-full border-2 border-ink bg-paper">
          <motion.div className="h-full origin-left bg-ink" initial={false} animate={{ scaleX: left }} transition={{ duration: 0.6, ease: [0.19, 1, 0.22, 1] }} />
        </div>
        <div className="mt-[3cqw] flex justify-between text-[4.6cqw] font-medium tabular-nums">
          <span>Max {face.perTxMax} a payment</span><span>{face.expires}</span>
        </div>
      </div>
    </div>
  );
}

function Chip() {
  return (
    <svg viewBox="0 0 40 30" className="w-[12cqw] shrink-0" aria-hidden>
      <rect x="1.5" y="1.5" width="37" height="27" rx="6" fill="#fff" stroke="#141414" strokeWidth="2.5" />
      <path d="M1.5 11h12v8h-12M38.5 11h-12v8h12M13.5 1.5v27M26.5 1.5v27" fill="none" stroke="#141414" strokeWidth="2" />
    </svg>
  );
}
