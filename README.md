# ONCE

**Hit every sigil once. Never twice.** A 60-second arcade game built to run unattended at an esports booth.

**Play:** https://shine-5705.github.io/once-arcade/ (mouse, touch or pen; keyboard for menus) ·
**Video:** see the Devpost entry · **Licence:** MIT

Cloud9 × JetBrains "Sky's The Limit" Hackathon 2026, **Category 3: Event Mini Game**. Built with JetBrains
WebStorm ([how](docs/JETBRAINS.md)).

![Gameplay](docs/screenshots/4-play.png)

## The game
Sigils pop up for about a second. Hit one and it's **burned**: you score, and it flies into your tray. Burned
sigils keep coming back as traps, and hitting one again costs 150 points and your streak.

A run is three quick games, like a best-of-three. Eight new sigils join each game, and **everything you burned
stays burned**. That's the Fearless Draft rule from pro esports turned into a reflex and memory test: in the later
games the screen is mostly traps, and your eyes have to find the few sigils you haven't used yet.

- Learnable in five seconds: one rule, and the how-to screen has three cards and starts itself.
- **Fast:** 55 s standard or 40 s quick mode, plus about 15 s for initials. That's roughly 50 players an hour at
  one screen. This is our estimate from the run length, not a measurement.
- **Satisfying:** speed bonus, a multiplier up to ×3, synthesized sound, a burn tray that flashes when you slip.
- **A shareable result:** final score, a title, the rank on today's board, sigils burned, repeats, average reaction
  time, best streak, traps left alone, tap accuracy, and a points breakdown per game.

## Booth-ready by design
| Booth problem | What ONCE does |
|---|---|
| Nobody is looking at the screen | **Attract mode:** a scripted bot plays a dimmed demo behind the title and today's board |
| Unfair leaderboards (luck of the spawns) | **Daily pattern:** the whole series is generated from the date, so everyone today plays the identical schedule. Operators can switch to a **session code** for a separate board (e.g. per event day or stage) |
| Long lines | **Quick mode** (40 s), auto-start after the how-to, auto-return to the start screen after 30 s idle (configurable) |
| Offensive names on the big screen | Three-letter arcade initials with a blocklist |
| Flaky venue Wi-Fi | Static site, no backend, no external requests, works offline after the first load (service worker). It can also run from a laptop with `npm run preview` |
| Staff need control | Hidden **operator panel** (Shift+O, or five quick taps in the top-left corner): pattern, session code, run length, sound, reduced motion, idle timeout, fullscreen, CSV export of the board, clear today's board (two-tap confirm) |
| Accessibility | Each sigil differs in outline *and* in an inner mark that has its own glyph and color (color-blind safe). Honours `prefers-reduced-motion`. Large targets (radius 6% of screen height) |

## How it's built
- **TypeScript + Vite + Canvas 2D, no runtime dependencies.** About 28 kB of JS.
- `src/core/`: the rules engine. It's pure and deterministic, so the same seed and the same timed inputs always
  give the same score:
  - `schedule.ts`: seeded spawn schedule with enforced invariants;
  - `game.ts`: burns, scoring, combo, events, stats;
  - `bot.ts`: scripted players for attract mode and balance runs;
  - `board.ts`: leaderboard and CSV.
- `src/render.ts`: sigils drawn from code, burn tray, effects. `src/audio.ts`: WebAudio synthesis.
  `src/main.ts`: screens, input, operator panel.
- **Tests (`npm test`, 13):** schedule invariants over 60 seeds and 2 configs (determinism, every sigil debuts in its
  own game, no duplicate on screen, concurrency cap, no overlapping targets), scoring and repeat penalty, burns
  carrying across games, combo cap, fair-board determinism, ending, leaderboard.
- **End-to-end (`scripts/e2e.py`):** headless Chrome plays a full series with real mouse clicks, deliberately
  including repeats. It then saves initials, checks the board and opens the operator panel, and fails on any
  console error. This harness also took the screenshots and recorded the demo video.
- **Balance (`node scripts/simulate.ts 200`):** three scripted bot profiles over 200 seeds. These are tuning tools,
  not a model of people. Results are in [docs/DESIGN.md](docs/DESIGN.md).
- **CI:** GitHub Actions runs the tests, the balance simulation and a strict type-check and build, then deploys to
  GitHub Pages.

## JetBrains
WebStorm 2026.3 inspections ran with a committed profile (`scripts/jetbrains-inspect.sh`). The first run found 24
issues, including a real CSS bug: an invalid `font` shorthand that browsers silently dropped. 3 findings remain,
all documented false positives. Shared `.idea` run configurations and `.junie/guidelines.md` are committed.
Details: [docs/JETBRAINS.md](docs/JETBRAINS.md). AI workflow story: [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md).

## Run it
```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # rules-engine tests
npm run build && npx vite preview --port 4317 && python3 scripts/e2e.py   # full browser playthrough
```
URL options: `?quick=1` (40 s mode), `?seed=anything` (fixed pattern).

## Originality and assets
All art is drawn in code, and all sound is synthesized. No third-party fonts, images, music or game IP. ONCE is
not based on any Riot Games title. The Fearless idea is a rules concept from esports formats, and no names or
assets are taken from any game. The code is MIT-licensed.

## Honest limits
- It hasn't been tested with real booth players yet. The score titles and balance come from scripted bots.
- The leaderboard is per device (localStorage). That's fine for one booth screen, but there's no cross-booth sync.
- A mouse or touchscreen is required for play. A controller isn't supported yet.
