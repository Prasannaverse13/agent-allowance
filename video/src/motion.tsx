/** Small motion building blocks. Everything is driven by the frame number, so renders are exact. */
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, SANS, SNAP } from "./theme";

const ease = Easing.bezier(...SNAP);

/** 0 to 1 over `duration` frames, starting at `start`. */
export function useProgress(start: number, duration: number): number {
  const frame = useCurrentFrame();
  return interpolate(frame, [start, start + duration], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
}

export function useSpring(start: number, config: { damping?: number; stiffness?: number; mass?: number } = {}): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping: 15, stiffness: 140, ...config } });
}

/** Rises in from below, unmasked word by word. */
export function Words({ text, start = 0, gap = 3, style }: { text: string; start?: number; gap?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  return (
    <span style={{ display: "inline", ...style }}>
      {text.split(" ").map((word, i) => {
        const t = interpolate(frame, [start + i * gap, start + i * gap + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.12em", marginBottom: "-0.12em" }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - t) * 110}%)` }}>{word}&nbsp;</span>
          </span>
        );
      })}
    </span>
  );
}

/** Slow-moving blurred colour fields, like the reference video's backgrounds. */
export function Glow({ colors, dark = false }: { colors: string[]; dark?: boolean }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: dark ? C.ink : C.paper, overflow: "hidden" }}>
      {colors.map((color, i) => {
        const angle = frame / 90 + (i * Math.PI * 2) / colors.length;
        const x = 50 + Math.cos(angle) * 28;
        const y = 50 + Math.sin(angle * 1.3) * 24;
        return (
          <div key={i} style={{
            position: "absolute", left: `${x}%`, top: `${y}%`, width: 1100, height: 1100, borderRadius: "50%",
            background: color, filter: "blur(160px)", opacity: dark ? 0.55 : 0.8, transform: "translate(-50%, -50%)",
          }} />
        );
      })}
    </AbsoluteFill>
  );
}

/** Fades the whole scene in and out, so cuts never feel abrupt. */
export function SceneFade({ frames, children }: { frames: number; children: ReactNode }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8, frames - 8, frames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity, fontFamily: SANS, color: C.ink }}>{children}</AbsoluteFill>;
}

export function Centered({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", ...style }}>{children}</AbsoluteFill>;
}

/** A rubber stamp that slams down. */
export function Stamp({ text, start, color = C.blocked, rotate = -8, size = 64 }: { text: string; start: number; color?: string; rotate?: number; size?: number }) {
  const s = useSpring(start, { damping: 11, stiffness: 260 });
  const frame = useCurrentFrame();
  if (frame < start) return null;
  return (
    <div style={{
      display: "inline-block", border: `6px solid ${color}`, color, borderRadius: 18, padding: "6px 26px", fontWeight: 800,
      fontSize: size, letterSpacing: "0.02em", transform: `rotate(${rotate}deg) scale(${interpolate(s, [0, 1], [2.4, 1])})`,
      opacity: Math.min(1, s * 2), background: "rgba(255,255,255,0.92)",
    }}>{text}</div>
  );
}

/** Pointer that glides between points and clicks. Points are [frame, x, y, click?]. */
export function Cursor({ path }: { path: [number, number, number, boolean?][] }) {
  const frame = useCurrentFrame();
  const frames = path.map((p) => p[0]);
  const x = interpolate(frame, frames, path.map((p) => p[1]), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const y = interpolate(frame, frames, path.map((p) => p[2]), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const click = path.find((p) => p[3] && frame >= p[0] && frame < p[0] + 14);
  const ring = click ? (frame - click[0]) / 14 : 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none", zIndex: 50 }}>
      {click && <div style={{ position: "absolute", left: -30 * ring, top: -30 * ring, width: 60 * ring, height: 60 * ring, borderRadius: "50%", border: `4px solid ${C.ink}`, opacity: 1 - ring }} />}
      <svg width="46" height="46" viewBox="0 0 24 24" style={{ transform: `scale(${click && ring < 0.5 ? 0.85 : 1})`, filter: "drop-shadow(0 4px 8px rgba(0,0,0,.25))" }}>
        <path d="M4 2l16 9-7 2-3 7z" fill={C.ink} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
