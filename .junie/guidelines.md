# Junie guidelines for ONCE

Project: a 60-second booth arcade game (Vite + TypeScript + Canvas 2D, no runtime dependencies).

## Hard rules
- Rules live in `src/core/` and must stay pure and deterministic: same seed + same timed inputs = same score.
  No `Math.random()` in `src/core` (use `makeRng`). Rendering, audio and DOM stay outside `src/core`.
- Original assets only: sigils are drawn from code, sounds are synthesised. No third-party art, fonts, music or
  game IP. Do not add Riot or other publisher assets.
- Never invent player statistics. Balance numbers come from `scripts/simulate.ts` and must be labelled as bot runs.
- Restrained UI: dark navy, neutral text, one accent (`#38bdf8`), red only for penalties.

## Before you finish a task
1. `npm test` passes.
2. `npm run build` passes (tsc strict + vite).
3. `node scripts/simulate.ts 200` still shows sharp > demo > casual median scores.
4. Run WebStorm inspections (`scripts/jetbrains-inspect.sh`) and do not add new findings.
