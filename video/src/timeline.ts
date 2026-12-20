import { FPS, SCENES, TAIL_SECONDS, type SceneId } from "./script";
import timing from "./timing.json";

/** Seconds of narration per scene, measured by scripts/voice.mts. Empty until the voice is made. */
const voice = timing as Partial<Record<SceneId, number>>;

export interface Slot {
  id: SceneId;
  from: number;
  frames: number;
  /** Frames of narration, or 0 when there is no voice file yet. */
  voiceFrames: number;
}

export const TIMELINE: Slot[] = (() => {
  let from = 0;
  return SCENES.map(({ id, minSeconds }) => {
    const spoken = voice[id];
    const seconds = Math.max(minSeconds, spoken ? spoken + TAIL_SECONDS : 0);
    const frames = Math.round(seconds * FPS);
    const slot = { id, from, frames, voiceFrames: spoken ? Math.round(spoken * FPS) : 0 };
    from += frames;
    return slot;
  });
})();

export const TOTAL_FRAMES = TIMELINE.reduce((sum, slot) => sum + slot.frames, 0);
export const hasVoice = Object.keys(voice).length > 0;
