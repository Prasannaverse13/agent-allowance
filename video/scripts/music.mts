/**
 * Synthesizes the background music on this machine: an original electronic pop track at 112 BPM
 * (Am, F, C, G). No service, key or licence needed. Writes public/audio/music.mp3.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import ffmpeg from "ffmpeg-static";

const RATE = 44100;
const BPM = 112;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const BARS = 60;
const length = Math.ceil((BARS * BAR + 3) * RATE);
const left = new Float32Array(length);
const right = new Float32Array(length);
/** Kick envelope, used to duck bass and pads (sidechain pumping). */
const duck = new Float32Array(length).fill(1);

let seed = 7;
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 31 - 1;
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const add = (i: number, l: number, r: number) => {
  if (i >= 0 && i < length) { left[i] += l; right[i] += r; }
};

// A minor, F major, C major, G major. Roots in octave 2, chord tones around middle C.
const CHORDS = [
  { root: 45, tones: [57, 60, 64, 69] },
  { root: 41, tones: [57, 60, 65, 69] },
  { root: 48, tones: [55, 60, 64, 67] },
  { root: 43, tones: [55, 59, 62, 67] },
];

function kick(t: number, gain = 0.9) {
  const start = Math.floor(t * RATE);
  const n = Math.floor(0.4 * RATE);
  let phase = 0;
  for (let k = 0; k < n; k++) {
    const s = k / RATE;
    phase += (2 * Math.PI * (45 + 95 * Math.exp(-s * 28))) / RATE;
    const v = Math.sin(phase) * Math.exp(-s * 7) * gain + (k < 60 ? noise() * 0.15 * (1 - k / 60) : 0);
    add(start + k, v, v);
  }
  for (let k = 0; k < Math.floor(0.3 * RATE); k++) {
    const i = start + k;
    if (i < length) duck[i] = Math.min(duck[i], 1 - 0.65 * Math.exp(-(k / RATE) * 9));
  }
}

function clap(t: number, gain = 0.32) {
  const start = Math.floor(t * RATE);
  let prev = 0;
  for (let k = 0; k < Math.floor(0.25 * RATE); k++) {
    const s = k / RATE;
    const raw = noise();
    const hp = raw - prev;
    prev = raw;
    const bursts = s < 0.03 ? (Math.floor(s / 0.01) % 2 === 0 ? 1 : 0.4) : 1;
    const v = (hp * 0.7 + Math.sin(2 * Math.PI * 190 * s) * 0.3 * Math.exp(-s * 40)) * Math.exp(-s * 16) * bursts * gain;
    add(start + k, v * 0.9, v);
  }
}

function hat(t: number, gain = 0.09, open = false) {
  const start = Math.floor(t * RATE);
  let prev = 0;
  const decay = open ? 9 : 45;
  for (let k = 0; k < Math.floor((open ? 0.3 : 0.08) * RATE); k++) {
    const raw = noise();
    const hp = raw - prev;
    prev = raw;
    const v = hp * Math.exp(-(k / RATE) * decay) * gain;
    add(start + k, v, v * 0.8);
  }
}

/** Saw-like voice through a one-pole low-pass, with a soft envelope. */
function synth(t: number, dur: number, midi: number, opts: { gain: number; cutoff: number; attack: number; release: number; detune?: number; pan?: number; ducked?: boolean }) {
  const start = Math.floor(t * RATE);
  const n = Math.floor((dur + opts.release) * RATE);
  const f = hz(midi);
  const voices = opts.detune ? [-opts.detune, 0, opts.detune] : [0];
  const phases = voices.map(() => (noise() + 1) / 2);
  const a = 1 - Math.exp((-2 * Math.PI * opts.cutoff) / RATE);
  let lp = 0;
  let lp2 = 0;
  const pan = opts.pan ?? 0;
  for (let k = 0; k < n; k++) {
    const s = k / RATE;
    let saw = 0;
    voices.forEach((cents, v) => {
      phases[v] = (phases[v] + (f * 2 ** (cents / 1200)) / RATE) % 1;
      saw += 2 * phases[v] - 1;
    });
    saw /= voices.length;
    lp += a * (saw - lp);
    lp2 += a * (lp - lp2);
    const env = Math.min(1, s / opts.attack) * (s > dur ? Math.exp(-(s - dur) / (opts.release / 4)) : 1);
    const i = start + k;
    const d = opts.ducked && i < length ? duck[i] : 1;
    const v = lp2 * env * opts.gain * d;
    add(i, v * (1 - pan) , v * (1 + pan));
  }
}

function pluck(t: number, midi: number, gain: number, pan: number) {
  const start = Math.floor(t * RATE);
  const f = hz(midi);
  const n = Math.floor(0.5 * RATE);
  for (let k = 0; k < n; k++) {
    const s = k / RATE;
    const tri = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * s));
    const sq = Math.sign(Math.sin(2 * Math.PI * f * 2 * s)) * 0.15;
    const v = (tri + sq * Math.exp(-s * 30)) * Math.exp(-s * 9) * gain;
    // Dotted-eighth echo.
    for (const [delay, g] of [[0, 1], [BEAT * 0.75, 0.35], [BEAT * 1.5, 0.15]] as const) {
      const i = start + k + Math.floor(delay * RATE);
      add(i, v * g * (1 - pan), v * g * (1 + pan));
    }
  }
}

function riser(t: number, dur: number, gain = 0.18) {
  const start = Math.floor(t * RATE);
  let lp = 0;
  for (let k = 0; k < Math.floor(dur * RATE); k++) {
    const p = k / (dur * RATE);
    const a = 1 - Math.exp((-2 * Math.PI * (300 + 7000 * p * p)) / RATE);
    lp += a * (noise() - lp);
    const v = lp * p * p * gain;
    add(start + k, v, v);
  }
}

function crash(t: number) {
  const start = Math.floor(t * RATE);
  let prev = 0;
  for (let k = 0; k < Math.floor(1.8 * RATE); k++) {
    const raw = noise();
    const v = (raw - prev) * Math.exp(-(k / RATE) * 2.2) * 0.12;
    prev = raw;
    add(start + k, v, v * 0.85);
  }
}

// Arrangement, in bars.
const has = (bar: number, from: number, to: number) => bar >= from && bar < to;
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
for (let bar = 0; bar < BARS; bar++) {
  const t0 = bar * BAR;
  const chord = CHORDS[bar % 4];
  const drums = has(bar, 4, 20) || has(bar, 24, 52);
  const full = has(bar, 12, 20) || has(bar, 24, 48);
  const outro = bar >= 52;

  // Kicks first so the duck envelope exists before ducked parts render.
  if (drums) for (let b = 0; b < 4; b++) kick(t0 + b * BEAT);
  if (bar === 4 || bar === 12 || bar === 24 || bar === 40) crash(t0);
  if (has(bar, 0, 4) || has(bar, 20, 24)) {
    if (bar === 3 || bar === 23) riser(t0, BAR);
  }
  if (bar === 11 || bar === 39) riser(t0 + BAR / 2, BAR / 2, 0.14);

  // Pad, always, quieter in the intro and outro.
  for (const tone of chord.tones) {
    synth(t0, BAR - 0.05, tone, { gain: outro ? 0.05 : 0.07, cutoff: full ? 2600 : 1400, attack: 0.25, release: 0.8, detune: 12, pan: (tone % 3 - 1) * 0.3, ducked: drums });
  }
  // Bass: eighth notes, octave jumps on the offbeat when full.
  if (drums || outro) {
    for (let e = 0; e < 8; e++) {
      const midi = chord.root + (full && e % 2 === 1 ? 12 : 0);
      synth(t0 + e * (BEAT / 2), BEAT / 2 - 0.04, midi, { gain: 0.32, cutoff: full ? 900 : 600, attack: 0.005, release: 0.05, ducked: true });
    }
  }
  // Hats and claps.
  if (drums) {
    for (let e = 0; e < 8; e++) hat(t0 + e * (BEAT / 2) + BEAT / 4, e % 2 ? 0.08 : 0.06, e === 7 && bar % 4 === 3);
    if (full || has(bar, 8, 12)) { clap(t0 + BEAT); clap(t0 + 3 * BEAT); }
    if (full) for (let s = 0; s < 16; s += 2) hat(t0 + s * (BEAT / 4), 0.035);
  }
  // Pluck arpeggio, sixteenths.
  if (!outro || bar < 56) {
    const steps = has(bar, 0, 4) || has(bar, 20, 24) ? 8 : 16;
    for (let s = 0; s < steps; s++) {
      const tone = chord.tones[ARP[s % 8]] + 12;
      pluck(t0 + s * (BAR / steps), tone, full ? 0.07 : 0.055, s % 2 ? 0.35 : -0.35);
    }
  }
  // Top melody in the full sections.
  if (full) {
    const line = [chord.tones[3] + 12, chord.tones[2] + 12, chord.tones[3] + 12, chord.tones[1] + 12];
    line.forEach((midi, b) => synth(t0 + b * BEAT, BEAT * 0.8, midi, { gain: 0.05, cutoff: 3200, attack: 0.01, release: 0.25, detune: 6 }));
  }
}

// Master: gentle saturation, then normalise to -1 dBFS, fade the last two seconds.
let peak = 0;
for (let i = 0; i < length; i++) {
  left[i] = Math.tanh(left[i] * 1.2);
  right[i] = Math.tanh(right[i] * 1.2);
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
}
const scale = 0.89 / peak;
const fade = 2 * RATE;
const pcm = Buffer.alloc(length * 4);
for (let i = 0; i < length; i++) {
  const f = i > length - fade ? (length - i) / fade : 1;
  pcm.writeInt16LE(Math.round(left[i] * scale * f * 32767), i * 4);
  pcm.writeInt16LE(Math.round(right[i] * scale * f * 32767), i * 4 + 2);
}
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 4, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34);
header.write("data", 36); header.writeUInt32LE(pcm.length, 40);

mkdirSync("public/audio", { recursive: true });
writeFileSync("public/audio/music.wav", Buffer.concat([header, pcm]));
execFileSync(ffmpeg as unknown as string, ["-y", "-hide_banner", "-loglevel", "error", "-i", "public/audio/music.wav", "-b:a", "192k", "public/audio/music.mp3"]);
unlinkSync("public/audio/music.wav");
const flags = JSON.parse(readFileSync("src/audio.json", "utf8"));
writeFileSync("src/audio.json", `${JSON.stringify({ ...flags, music: true }, null, 2)}\n`);
console.log(`Music saved to public/audio/music.mp3 (${(length / RATE).toFixed(1)}s)`);
