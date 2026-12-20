/** Makes the background music with MiniMax, instrumental only. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("public/audio", { recursive: true });
execFileSync("mmx", [
  "music", "generate", "--instrumental", "--non-interactive", "--quiet",
  "--prompt", "Modern upbeat tech product launch, confident and playful, clean electronic pop with punchy drums, plucky synths and warm bass, builds after the intro, polished and bright",
  "--genre", "electronic pop", "--mood", "optimistic, confident", "--bpm", "112",
  "--use-case", "background music under a voiceover for a two minute product launch video",
  "--avoid", "vocals, long silences, harsh distortion",
  "--out", "public/audio/music.mp3",
], { stdio: "inherit", shell: process.platform === "win32" });
const flags = JSON.parse(readFileSync("src/audio.json", "utf8"));
writeFileSync("src/audio.json", `${JSON.stringify({ ...flags, music: true }, null, 2)}\n`);
console.log("Music saved to public/audio/music.mp3");
