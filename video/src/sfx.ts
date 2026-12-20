import { TIMELINE } from "./timeline";
import type { SceneId } from "./script";

export type Sound = "whoosh" | "pop" | "click" | "tick" | "stamp" | "buzz" | "snip" | "chime" | "type";

export interface Cue {
  at: number;
  sound: Sound;
  volume?: number;
}

/**
 * Sound effects, placed at the same moments as the animations in scenes.tsx. Positions are given as
 * a share of each scene's length, because that is how the scenes time themselves.
 */
const PLAN: Record<SceneId, [number, Sound, number?][]> = {
  hook: [[0.02, "pop"], [0.22, "pop"], [0.42, "pop"], [0.62, "whoosh", 0.6]],
  problem: [[0.03, "whoosh"], [0.2, "tick"], [0.24, "tick"], [0.28, "tick"], [0.45, "buzz", 0.35]],
  reveal: [[0.02, "whoosh"], [0.12, "chime", 0.6]],
  policy: [[0.12, "pop"], [0.25, "pop"], [0.38, "pop"], [0.5, "pop"], [0.72, "stamp", 0.7]],
  signin: [[0.02, "whoosh"], [0.3, "tick"], [0.34, "tick"], [0.38, "tick"]],
  create: [[0.24, "click"], [0.35, "whoosh"]],
  pay: [[0.03, "whoosh"], [0.06, "type", 0.3], [0.17, "chime", 0.35], [0.28, "chime", 0.35], [0.39, "chime", 0.35], [0.5, "chime", 0.35], [0.61, "chime", 0.35], [0.72, "chime", 0.35]],
  blocked: [[0.05, "whoosh"], [0.09, "stamp", 0.7], [0.33, "whoosh"], [0.37, "stamp", 0.7], [0.6, "whoosh"], [0.64, "stamp", 0.7]],
  bypass: [[0.03, "whoosh"], [0.06, "type", 0.3], [0.4, "buzz", 0.4], [0.62, "stamp", 0.8]],
  revoke: [[0.22, "click"], [0.42, "snip", 0.8]],
  stack: [[0.02, "whoosh"], [0.05, "pop"], [0.1, "pop"], [0.15, "pop"], [0.2, "pop"]],
  end: [[0.02, "whoosh"], [0.05, "chime", 0.7]],
};

export function cues(): Cue[] {
  return TIMELINE.flatMap(({ id, from, frames }) =>
    PLAN[id].map(([share, sound, volume]) => ({ at: from + share * frames, sound, volume })));
}
