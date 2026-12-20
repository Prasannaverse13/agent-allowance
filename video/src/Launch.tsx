import { AbsoluteFill, Html5Audio, Sequence, interpolate, staticFile } from "remotion";
import { SceneFade } from "./motion";
import { SCENE_COMPONENTS } from "./scenes";
import { cues } from "./sfx";
import { C } from "./theme";
import { TIMELINE, TOTAL_FRAMES, hasVoice } from "./timeline";
import audio from "./audio.json";

/** Which audio files exist, written by the audio scripts. */
const have = audio as { music?: boolean; sfx?: boolean };

export function Launch() {
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      {TIMELINE.map(({ id, from, frames }) => {
        const Scene = SCENE_COMPONENTS[id];
        return (
          <Sequence key={id} from={from} durationInFrames={frames} name={id}>
            <SceneFade frames={frames}><Scene f={frames} /></SceneFade>
          </Sequence>
        );
      })}

      {hasVoice && TIMELINE.map(({ id, from }) => (
        <Sequence key={`voice-${id}`} from={from + 4} name={`voice ${id}`}>
          <Html5Audio src={staticFile(`audio/voice/${id}.mp3`)} />
        </Sequence>
      ))}

      {have.music && (
        <Html5Audio
          src={staticFile("audio/music.mp3")}
          loop
          // Quieter under the narration, and fading out at the end.
          volume={(frame) => interpolate(frame, [0, 20, TOTAL_FRAMES - 60, TOTAL_FRAMES], [0, hasVoice ? 0.22 : 0.6, hasVoice ? 0.22 : 0.6, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
        />
      )}

      {have.sfx && cues().map((cue, i) => (
        <Sequence key={`sfx-${i}`} from={Math.round(cue.at)} name={`sfx ${cue.sound}`}>
          <Html5Audio src={staticFile(`audio/sfx/${cue.sound}.wav`)} volume={cue.volume ?? 0.5} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
