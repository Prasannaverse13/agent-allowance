import { Composition } from "remotion";
import { Launch } from "./Launch";
import { FPS } from "./script";
import { TOTAL_FRAMES } from "./timeline";

export function Root() {
  return <Composition id="Launch" component={Launch} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />;
}
