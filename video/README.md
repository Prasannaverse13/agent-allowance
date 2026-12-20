# Launch video

A product video for AgentAllowance, made with [Remotion](https://www.remotion.dev) from the app's real screens.

```bash
pnpm install --ignore-workspace
pip install edge-tts   # free narration, no account or key
pnpm capture   # screenshots, with pnpm demo:start running in the project root
pnpm audio     # sound effects, narration and music
pnpm render    # out/agent-allowance-launch.mp4
```

The narration lives in `src/script.ts`. Each scene stretches to fit its line.

All audio is made with free tools:

- Sound effects: generated with ffmpeg (`scripts/sfx.mts`).
- Narration: Microsoft neural voices through [edge-tts](https://github.com/rany2/edge-tts) (`scripts/voice.mts`). Change the voice with `VOICE=en-US-AvaNeural pnpm audio`.
- Music: an original track synthesized in code at 112 BPM (`scripts/music.mts`). No samples, so no licence questions.

On a machine with little memory, render the picture in pieces and mix the sound with ffmpeg instead:

```bash
npx remotion bundle --out-dir .remotion/bundle
npx remotion render .remotion/bundle Launch out/parts/p0.mp4 --frames=0-299 --muted --concurrency=1 --crf=18
# ...one command per 300 frames, then join them into out/parts/video.mp4 with ffmpeg's concat demuxer
pnpm mix out/parts/video.mp4 out/agent-allowance-launch.mp4
```
