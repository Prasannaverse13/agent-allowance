/**
 * Mixes the soundtrack with ffmpeg from the same timeline and cues the composition uses, then puts it
 * under a silent render. Lighter than rendering audio through Remotion's browser, for low-memory
 * machines: render the picture with `--muted` (in chunks if needed), then run
 * `tsx scripts/mix.mts <silent.mp4> <out.mp4>`.
 */
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import audio from "../src/audio.json" with { type: "json" };
import { FPS } from "../src/script.ts";
import { cues } from "../src/sfx.ts";
import { TIMELINE, TOTAL_FRAMES, hasVoice } from "../src/timeline.ts";

const [video = "out/parts/video.mp4", out = "out/agent-allowance-launch.mp4"] = process.argv.slice(2);
const have = audio as { music?: boolean; sfx?: boolean };
const total = TOTAL_FRAMES / FPS;

const inputs: string[] = [];
const chains: string[] = [];
const at = (frames: number) => Math.max(0, Math.round((frames / FPS) * 1000));

function track(file: string, filters: string) {
  const n = inputs.length;
  inputs.push("-i", file);
  chains.push(`[${n / 2 + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,${filters}[a${n / 2}]`);
}

if (hasVoice) {
  for (const { id, from } of TIMELINE) track(`public/audio/voice/${id}.mp3`, `adelay=${at(from + 4)}:all=1`);
}
if (have.music) {
  const music = hasVoice ? 0.15 : 0.6;
  track("public/audio/music.mp3", `atrim=0:${total},volume=${music},afade=t=in:d=${20 / FPS},afade=t=out:st=${total - 60 / FPS}:d=${60 / FPS}`);
}
if (have.sfx) {
  for (const cue of cues()) track(`public/audio/sfx/${cue.sound}.wav`, `volume=${cue.volume ?? 0.5},adelay=${at(Math.round(cue.at))}:all=1`);
}

const count = inputs.length / 2;
const labels = Array.from({ length: count }, (_, i) => `[a${i}]`).join("");
const graph = `${chains.join(";")};${labels}amix=inputs=${count}:normalize=0:dropout_transition=0,atrim=0:${total},loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=limit=0.89[mix]`;

execFileSync(ffmpeg as unknown as string, [
  "-y", "-hide_banner", "-loglevel", "error",
  "-i", video, ...inputs,
  "-filter_complex", graph,
  "-map", "0:v", "-map", "[mix]",
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart",
  out,
], { stdio: "inherit" });
console.log(`Saved ${out} (${count} audio tracks, ${total.toFixed(1)}s)`);
