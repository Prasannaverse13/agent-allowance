/**
 * Narrates each line in src/script.ts with MiniMax, measures it, and writes src/timing.json so that
 * every scene lasts as long as its line. Needs `mmx auth login --api-key <key>` once.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import ffmpeg from "ffmpeg-static";
import { SCENES } from "../src/script.ts";

const VOICE = process.env.VOICE ?? "English_expressive_narrator";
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
  const out = `${dir}/${id}.mp3`;
  execFileSync("mmx", ["speech", "synthesize", "--text", line, "--voice", VOICE, "--speed", "1.05", "--out", out, "--quiet", "--non-interactive"], { stdio: "inherit", shell: process.platform === "win32" });
  timing[id] = Number(duration(out).toFixed(2));
  console.log(`${id.padEnd(8)} ${timing[id]}s`);
}
writeFileSync("src/timing.json", `${JSON.stringify(timing, null, 2)}\n`);
const total = Object.values(timing).reduce((a, b) => a + b, 0);
console.log(`Narration: ${total.toFixed(1)}s`);
