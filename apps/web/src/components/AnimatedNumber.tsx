"use client";
import { useMotionValueEvent, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";

const format = (value: number) => {
  const decimals = Math.min(Math.max((String(Number(value.toFixed(7))).split(".")[1] ?? "").length, 2), 4);
  return value.toFixed(decimals);
};

/** Counts to its new value. Screen readers and reduced motion get the final value at once. */
export function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  const spring = useSpring(value, { stiffness: 140, damping: 24 });
  useEffect(() => {
    if (still) spring.jump(value);
    else spring.set(value);
  }, [spring, still, value]);
  useMotionValueEvent(spring, "change", (now) => {
    // Fixed decimals while counting, so the width does not jitter.
    if (ref.current) ref.current.textContent = Math.abs(now - value) < 0.0005 ? format(value) : now.toFixed(2);
  });
  return <><span ref={ref} aria-hidden suppressHydrationWarning>{format(value)}</span><span className="sr-only">{format(value)}</span></>;
}
