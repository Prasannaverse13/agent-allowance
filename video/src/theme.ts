import { loadFont as loadGabarito } from "@remotion/google-fonts/Gabarito";
import { loadFont as loadMono } from "@remotion/google-fonts/SplineSansMono";

/** Same tokens as apps/web/src/app/globals.css, so the video looks like the product. */
export const C = {
  ink: "#141414",
  paper: "#ffffff",
  floor: "#eef0ec",
  copy: "#4d514b",
  cta: "#ffd02e",
  paid: "#0b7a43",
  blocked: "#c8281c",
  sky: "#9fcdff",
  tangerine: "#ff9c57",
  mint: "#93e6b3",
  bubble: "#ffb3d6",
} as const;

export const PAINTS = [C.sky, C.tangerine, C.mint, C.bubble];

export const SANS = loadGabarito("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin"] }).fontFamily;
export const MONO = loadMono("normal", { weights: ["400", "600"], subsets: ["latin"] }).fontFamily;

/** Snappy ease-out, the same curve the app uses. */
export const SNAP = [0.19, 1, 0.22, 1] as const;
