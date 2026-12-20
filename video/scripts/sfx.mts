/** Makes the sound effects with ffmpeg's tone and noise generators. No samples, so no licences. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import ffmpeg from "ffmpeg-static";

const dir = "public/audio/sfx";
mkdirSync(dir, { recursive: true });

const SOUNDS: Record<string, string> = {
  whoosh: "anoisesrc=c=pink:d=0.55:a=0.6,bandpass=f=900:width_type=o:w=2,afade=t=in:d=0.25:curve=exp,afade=t=out:st=0.25:d=0.3",
  pop: "aevalsrc='0.6*sin(2*PI*(380+900*exp(-30*t))*t)*exp(-22*t)':d=0.18",
  click: "aevalsrc='0.5*sin(2*PI*2400*t)*exp(-90*t)+0.3*sin(2*PI*900*t)*exp(-60*t)':d=0.06",
  tick: "aevalsrc='0.45*sin(2*PI*1500*t)*exp(-55*t)':d=0.08",
  stamp: "aevalsrc='0.9*sin(2*PI*(55+80*exp(-25*t))*t)*exp(-9*t)+0.25*(random(0)*2-1)*exp(-40*t)':d=0.45,lowpass=f=1400",
  buzz: "aevalsrc='0.22*(sgn(sin(2*PI*98*t))+sgn(sin(2*PI*103*t)))*min(1\\,20*t)*exp(-3*t)':d=0.5,lowpass=f=1800",
  snip: "aevalsrc='(random(0)*2-1)*(exp(-120*t)+exp(-120*abs(t-0.11))*gt(t\\,0.11))*0.7':d=0.25,highpass=f=2500",
  chime: "aevalsrc='0.32*sin(2*PI*880*t)*exp(-5*t)+0.22*sin(2*PI*1320*t)*exp(-6*t)+0.12*sin(2*PI*1760*t)*exp(-8*t)':d=1.1",
  type: "aevalsrc='0.35*sin(2*PI*3200*t)*exp(-120*mod(t\\,0.075))*(0.6+0.4*sin(2*PI*3*t))':d=1.3,highpass=f=1200",
};

for (const [name, graph] of Object.entries(SOUNDS)) {
  execFileSync(ffmpeg as unknown as string, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", graph, "-ac", "2", "-ar", "48000", `${dir}/${name}.wav`]);
  console.log("made", name);
}
const flags = JSON.parse(readFileSync("src/audio.json", "utf8"));
writeFileSync("src/audio.json", `${JSON.stringify({ ...flags, sfx: true }, null, 2)}\n`);
