# Launch video

A product video for AgentAllowance, made with [Remotion](https://www.remotion.dev) from the app's real screens.

```bash
pnpm install --ignore-workspace
pnpm capture   # screenshots, with pnpm demo:start running in the project root
pnpm audio     # sound effects, narration and music. Needs `mmx auth login --api-key <key>`
pnpm render    # out/agent-allowance-launch.mp4
```

The narration lives in `src/script.ts`. Each scene stretches to fit its line. Sound effects are generated with ffmpeg, and narration and music with MiniMax.
