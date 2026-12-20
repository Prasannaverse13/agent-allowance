/**
 * Narrates each line in src/script.ts with edge-tts (free, no account or key), measures it, and
 * writes src/timing.json so that every scene lasts as long as its line.
 * Needs Python and `pip install edge-tts` once. Pick another voice with VOICE=en-US-AvaNeural.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import ffmpeg from "ffmpeg-static";
import { SCENES } from "../src/script.ts";

const VOICE = process.env.VOICE ?? "en-US-AndrewNeural";
const RATE = process.env.RATE ?? "+6%";
const dir = "public/audio/voice";
mkdirSync(dir, { recursive: true });

/** Length in seconds, read from ffmpeg's report. */
function duration(file: string): number {
  let report = "";
  try {
    execFileSync(ffmpeg as unknown as string, ["-hide_banner", "-i", file], { stdio: "pipe" });
  } catch (error) {
    report = String((error as { stderr?: Buffer }).stderr ?? "");
  }
  const match = /Duration: (\d+):(\d+):([\d.]+)/.exec(report);
  if (!match) throw new Error(`Could not read the length of ${file}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

const timing: Record<string, number> = {};
for (const { id, line } of SCENES) {
  const raw = `${dir}/${id}.raw.mp3`;
  const out = `${dir}/${id}.mp3`;
  execFileSync("python", ["-m", "edge_tts", "--voice", VOICE, `--rate=${RATE}`, "--text", line, "--write-media", raw], { stdio: "inherit" });
  // Trim the silence edge-tts leaves at both ends so the scene timing is tight.
  execFileSync(ffmpeg as unknown as string, [
    "-y", "-hide_banner", "-loglevel", "error", "-i", raw,
    "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse",
    "-ar", "44100", "-b:a", "192k", out,
  ]);
  timing[id] = Number(duration(out).toFixed(2));
  console.log(`${id.padEnd(8)} ${timing[id]}s`);
}
writeFileSync("src/timing.json", `${JSON.stringify(timing, null, 2)}\n`);
const total = Object.values(timing).reduce((a, b) => a + b, 0);
console.log(`Narration: ${total.toFixed(1)}s`);
