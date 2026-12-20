/** Pieces of the product, redrawn so they can move frame by frame. */
import type { CSSProperties, ReactNode } from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { useSpring } from "./motion";
import { C, MONO, PAINTS, SANS } from "./theme";

/** A real screenshot of the app in a simple window frame. */
export function Screen({ name, width, style }: { name: string; width: number; style?: CSSProperties }) {
  return (
    <div style={{ width, borderRadius: 26, border: `3px solid ${C.ink}`, overflow: "hidden", background: C.paper, boxShadow: "0 40px 90px rgba(0,0,0,0.22)", ...style }}>
      <div style={{ height: 44, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", borderBottom: `2px solid ${C.ink}`, background: C.floor }}>
        {[C.blocked, C.cta, C.paid].map((c) => <span key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c, border: `2px solid ${C.ink}` }} />)}
        <span style={{ marginLeft: 18, fontFamily: MONO, fontSize: 17, color: C.copy }}>localhost:3210</span>
      </div>
      <Img src={staticFile(`shots/${name}.png`)} style={{ width: "100%", display: "block" }} />
    </div>
  );
}

const TEAR = [[64, 0], [58, 12], [63, 24], [55, 37], [60, 50], [52, 63], [57, 76], [49, 88], [53, 100]] as const;
const poly = (list: readonly (readonly [number, number])[]) => `polygon(${list.map(([x, y]) => `${x}% ${y}%`).join(",")})`;
const LEFT = poly([[0, 0], ...TEAR, [0, 100]]);
const RIGHT = poly([[100, 0], ...TEAR, [100, 100]]);

export interface CardProps {
  title: string;
  paint: number;
  left: number;
  cap: number;
  perTx: string;
  expires: string;
  width: number;
  /** Frame when the card is cut in two. */
  cutAt?: number;
  /** Frame when the card freezes. */
  frostAt?: number;
}

/** The agent card from the dashboard. */
export function Card(props: CardProps) {
  const frame = useCurrentFrame();
  const cut = props.cutAt !== undefined && frame >= props.cutAt;
  const s = useSpring(props.cutAt ?? 0, { damping: 9, stiffness: 90 });
  const frost = props.frostAt !== undefined ? interpolate(frame, [props.frostAt, props.frostAt + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const box: CSSProperties = { position: "relative", width: props.width, aspectRatio: "1.586" };
  if (!cut) {
    return (
      <div style={box}>
        <Face {...props} />
        {frost > 0 && (
          <div style={{ position: "absolute", inset: 0, borderRadius: props.width * 0.055, clipPath: `inset(0 ${100 - frost * 100}% 0 0)`, background: "repeating-linear-gradient(135deg, rgba(255,255,255,.45) 0 14px, rgba(255,255,255,.18) 14px 28px)", backdropFilter: "grayscale(1)" }} />
        )}
      </div>
    );
  }
  return (
    <div style={box}>
      <div style={{ position: "absolute", inset: 0, clipPath: LEFT, transform: `translateX(${-2 * s}%) rotate(${-5 * s}deg)` }}><Face {...props} dull /></div>
      <div style={{ position: "absolute", inset: 0, clipPath: RIGHT, transform: `translate(${4 * s}%, ${4 * s}%) rotate(${8 * s}deg)` }}><Face {...props} dull /></div>
    </div>
  );
}

function Face({ title, paint, left, cap, perTx, expires, width, dull }: CardProps & { dull?: boolean }) {
  const u = width / 100;
  const ratio = cap > 0 ? Math.max(0, Math.min(1, left / cap)) : 0;
  return (
    <div style={{
      position: "absolute", inset: 0, borderRadius: 5.5 * u, border: `${Math.max(3, 0.5 * u)}px solid ${C.ink}`, background: PAINTS[paint % 4],
      padding: 6 * u, display: "flex", flexDirection: "column", justifyContent: "space-between", fontFamily: SANS, color: C.ink, filter: dull ? "grayscale(1)" : undefined,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span style={{ fontSize: 6.2 * u, fontWeight: 600 }}>{title}</span>
        <svg viewBox="0 0 40 30" style={{ width: 12 * u }}><rect x="1.5" y="1.5" width="37" height="27" rx="6" fill="#fff" stroke={C.ink} strokeWidth="2.5" /><path d="M1.5 11h12v8h-12M38.5 11h-12v8h12M13.5 1.5v27M26.5 1.5v27" fill="none" stroke={C.ink} strokeWidth="2" /></svg>
      </div>
      <div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 2 * u }}>
          <span style={{ fontSize: 17 * u, fontWeight: 700, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{left.toFixed(2)}</span>
          <span style={{ fontSize: 5.2 * u, fontWeight: 500 }}>USDC left</span>
        </div>
        <div style={{ marginTop: 3.5 * u, height: 4 * u, borderRadius: 99, border: `${Math.max(2, 0.4 * u)}px solid ${C.ink}`, background: C.paper, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${ratio * 100}%`, background: C.ink }} />
        </div>
        <div style={{ marginTop: 3 * u, display: "flex", justifyContent: "space-between", fontSize: 4.6 * u, fontWeight: 500 }}>
          <span>Max {perTx} a payment</span><span>{expires}</span>
        </div>
      </div>
    </div>
  );
}

export interface Line {
  at: number;
  label: string;
  amount: string;
  note: string;
  blocked?: boolean;
}

/** The activity receipt. Each line prints at its frame. */
export function Receipt({ lines, width, title = "Activity" }: { lines: Line[]; width: number; title?: string }) {
  const frame = useCurrentFrame();
  const shown = lines.filter((l) => frame >= l.at).reverse();
  return (
    <div style={{
      width, background: C.floor, padding: "30px 32px 54px", fontFamily: MONO, fontSize: 25, color: C.ink, borderRadius: "6px 6px 0 0",
      maskImage: "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 26px 51% repeat-x, linear-gradient(#000 0 0) top / 100% calc(100% - 13px) no-repeat",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: SANS }}>
        <span style={{ fontSize: 40, fontWeight: 600 }}>{title}</span>
        <span style={{ fontSize: 22, display: "flex", alignItems: "center", gap: 10 }}><span style={{ width: 14, height: 14, borderRadius: 7, background: C.paid }} />Live</span>
      </div>
      <div style={{ borderTop: "3px dashed rgba(20,20,20,.35)", margin: "20px 0 6px" }} />
      {shown.map((l) => <ReceiptLine key={l.at} line={l} />)}
    </div>
  );
}

function ReceiptLine({ line }: { line: Line }) {
  const s = useSpring(line.at, { damping: 18, stiffness: 220 });
  const stamp = useSpring(line.at + 4, { damping: 10, stiffness: 300 });
  return (
    <div style={{ padding: "14px 0", borderBottom: "2px dashed #d3d7cf", transform: `translateY(${(1 - s) * -30}px)`, opacity: s }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
        <span>{line.label}</span>
        <span style={{ color: line.blocked ? C.blocked : C.ink, textDecoration: line.blocked ? "line-through" : undefined }}>{line.amount}</span>
      </div>
      <div style={{ marginTop: 4, fontSize: 20, fontWeight: 600, color: line.blocked ? C.blocked : C.paid, textAlign: "right", transform: line.blocked ? `scale(${interpolate(stamp, [0, 1], [1.6, 1])})` : undefined, transformOrigin: "right" }}>
        {line.note}
      </div>
    </div>
  );
}

/** A terminal window that types its lines. */
export function Terminal({ lines, width, start = 0, cps = 70 }: { lines: { text: ReactNode; plain: string; at: number }[]; width: number; start?: number; cps?: number }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ width, borderRadius: 22, background: C.ink, color: "#eaeaea", fontFamily: MONO, fontSize: 24, overflow: "hidden", boxShadow: "0 40px 90px rgba(0,0,0,0.3)" }}>
      <div style={{ padding: "14px 20px", display: "flex", gap: 10, borderBottom: "1px solid #333" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
      </div>
      <div style={{ padding: "22px 28px", lineHeight: 1.7, minHeight: 120 }}>
        {lines.filter((l) => frame >= start + l.at).map((l, i) => {
          const chars = Math.floor(((frame - start - l.at) / 30) * cps);
          return <div key={i} style={{ whiteSpace: "pre" }}>{chars >= l.plain.length ? l.text : l.plain.slice(0, chars)}</div>;
        })}
      </div>
    </div>
  );
}

/** A chat bubble, like the reference video's opening. */
export function Bubble({ who, children, start, mine = false, color }: { who: string; children: ReactNode; start: number; mine?: boolean; color?: string }) {
  const s = useSpring(start, { damping: 14, stiffness: 180 });
  const frame = useCurrentFrame();
  if (frame < start) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start", transform: `translateY(${(1 - s) * 40}px) scale(${0.9 + s * 0.1})`, opacity: s, transformOrigin: mine ? "right bottom" : "left bottom" }}>
      <span style={{ fontSize: 24, fontWeight: 600, color: C.copy, margin: "0 18px 8px" }}>{who}</span>
      <div style={{ maxWidth: 900, padding: "22px 32px", borderRadius: 34, fontSize: 40, lineHeight: 1.25, border: `3px solid ${C.ink}`, background: color ?? (mine ? C.ink : C.paper), color: mine && !color ? C.paper : C.ink }}>
        {children}
      </div>
    </div>
  );
}

export function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <path d="M6.5 17a9.5 9.5 0 0 1 19 0Z" fill={C.cta} stroke={C.ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M3 17h26v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" fill={C.ink} stroke={C.ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M9 22.5h14" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
