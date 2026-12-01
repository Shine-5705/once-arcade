# Devpost submission draft: ONCE (NOT SUBMITTED)

Hackathon: Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — https://cloud9.devpost.com/
Deadline: **12 Jan 2027, 11:00 AM PST = 13 Jan 2027, 12:30 AM IST**

This is a **second, separate submission**, in Category 3. The official rules allow it: "An Entrant may submit more
than one Submission, however, each Submission must be unique and substantially different from each of the
Entrant's other Submissions". DraftLab (Category 2) is a coaching web app, and ONCE is a fan-facing arcade game in a
different category with no shared code or data. Also: "A project can only win one (1) category prize and up to one
(1) bonus prize."

| Field | Value |
|---|---|
| Project name | ONCE |
| Tagline | Hit every sigil once. Never twice. A 60-second booth game that runs a whole event day by itself. |
| Category | **Category 3 (Event Mini Game)** |
| Code repository | https://github.com/Shine-5705/once-arcade (public, MIT license at the root) |
| Working demo | https://shine-5705.github.io/once-arcade/ |
| Demo video (YouTube, **Unlisted** per Shine's rule; rules ask for public, see note) | **TODO: upload `media/ONCE_demo.mp4` (2:08, silent with captions) and paste the link** |
| JetBrains tool(s) used | WebStorm 2026.3 (headless code inspections with a committed profile; shared run configurations). Add Junie/Air only if actually used. |
| Methodology write-up | Paste the section below; longer version in https://github.com/Shine-5705/once-arcade/blob/main/docs/DESIGN.md |
| Bonus: Best AI-Powered Workflow Story (optional) | https://github.com/Shine-5705/once-arcade/blob/main/docs/AI_WORKFLOW.md |
| Built with (tags) | typescript, vite, canvas, webaudio, github-pages, github-actions, playwright, webstorm |
| Try-it-out links | live game + repo (above) |

Video note: the official rules say the video "must be uploaded to and made publicly visible on YouTube". Shine's
standing rule is that every upload is Unlisted. Unlisted links still play for anyone who has them, but that may not
meet the rule as written. **Shine decides.**

---

## Text description (paste into "About the project")

### Inspiration
Booth games have about five seconds to explain themselves. After that they have to:
- keep a line moving;
- keep a leaderboard fair;
- run with nobody minding them;
- survive venue Wi-Fi.

We wanted a game you understand from one sentence and still want to replay, and we found that sentence in pro
esports. In **Fearless Draft**, a champion used once is gone for the rest of the series. ONCE turns that rule into a
reflex and memory game for anyone walking past.

### What it does
**Hit every sigil once. Never twice.**
- Sigils pop up for about a second. Your first hit on a sigil burns it and scores points plus a speed bonus.
- Burned sigils keep coming back as traps. Hit one again and you lose 150 points and your streak, and its slot in
  the burn tray flashes red.
- A run is a best-of-three in 55 seconds. Eight new sigils join each game, and everything you burned stays burned.
  By game 3 the screen is mostly traps, and you're hunting for the few sigils you haven't used.

It's built to be booth-ready:
- **Attract mode:** a bot plays a dimmed demo behind the title and today's board.
- **Daily pattern:** the whole series is generated from the date, so everyone today plays the identical schedule and
  the board is a fair comparison. Operators can set a session code for a separate board.
- **Arcade initials** with a blocklist, auto-start after the how-to, and auto-return after 30 s idle.
- **Hidden operator panel** (Shift+O or five corner taps): 40 s quick mode, sound, reduced motion, idle timeout,
  fullscreen, CSV export of the board, and a two-tap clear.
- **Works offline** after the first load. There's no backend and about 28 kB of JS.
- **Color-blind-safe sigils:** each one differs in outline and in an inner mark that has its own glyph and color.
- **Results screen:** score, title, rank today, sigils burned, repeats, measured average reaction time, best streak,
  traps left alone, accuracy, and a points breakdown per game.

### How we built it
- **TypeScript + Vite + Canvas 2D**, with no runtime dependencies. Sigils are drawn in code, and all sound is
  synthesized with WebAudio, so every asset is original.
- **A pure, seeded rules engine** (`src/core`): the same seed and the same timed taps always give the same score.
  - The spawn schedule enforces its invariants as it's built.
  - Scripted bots play the same engine for attract mode and for balance runs.
- **Tests:** 13 tests. Schedule invariants are checked over 60 seeds in both modes: determinism, every sigil debuts
  in its own game, never two copies on screen, the concurrency cap, and no overlapping targets.
- **End-to-end:** headless Chrome plays a full series with real clicks and fails on any console error. The same
  harness recorded the video.
- **CI:** GitHub Actions runs the tests, a 200-seed bot balance simulation and a strict type-check, then deploys to
  GitHub Pages.
- **JetBrains WebStorm:** WebStorm 2026.3 inspections run with a committed `.idea` profile
  (`scripts/jetbrains-inspect.sh`).
  - The first run found 24 issues. One was a real bug: an invalid CSS `font` shorthand that browsers silently
    dropped, so the key hint rendered in the wrong font.
  - It also flagged template-literal attribute interpolation. We moved the operator markup into a static
    `<template>`.
  - 3 findings remain, all documented false positives. The `.idea` run configurations and `.junie/guidelines.md`
    are committed.

### Challenges
- The first schedule could put **4 targets on screen under a cap of 3**, because random jitter bunched spawns
  together. A test caught it, and the generator now enforces the cap and the no-duplicate rule while it builds.
- In the first balance run, the casual bot's median score was 435 and its p10 was 0. First-time players would have
  finished on zero. Cutting the repeat penalty from 250 to 150 moved the casual median to 1,763, without changing the
  order (sharp > demo > casual).

### Accomplishments
- One rule, learnable in seconds, and the Fearless idea from Cloud9's own sport carries the whole design.
- A leaderboard that's fair by construction.
- It runs unattended and offline, with original assets only.

### What we learned
Determinism is a feature for events: it makes the board fair, the tests strong, and the demo reproducible.

### What's next
- A real booth playtest, then recalibrating the titles from human play. Today they're set from bot runs.
- Optional cross-booth board sync.
- Controller support and a two-player split screen.

---

## Methodology write-up (short, paste into the methodology field)

ONCE solves the booth problem with one rule borrowed from Fearless Draft: every sigil can be used once per series.

1. **Instant to learn, deep to master.** A run is three 15-second games.
   - Each game adds 8 new sigils. Older sigils return, as traps if you've burned them or as second chances if you
     haven't.
   - Lifetimes shrink from 1.5 s to 1.05 s, and the on-screen cap rises from 3 to 5.
   - Scoring rewards speed (up to +100) and clean streaks (up to ×3), and punishes repeats (−150).
2. **Fair by construction.** The schedule is a pure function of a daily seed or an operator session code, so every
   player on a board faces the identical series. Tests check over 60 seeds that the schedule is deterministic,
   that every sigil debuts in its own game, that copies never share the screen, that the cap is respected and that
   targets don't overlap.
3. **Unattended operation.**
   - Attract mode, auto-start and idle reset.
   - Initials with a blocklist.
   - A hidden operator panel with quick mode and CSV export.
   - Offline support.
4. **Honest numbers.** Balance was tuned with scripted bots over 200 seeds, and we label those numbers as bot runs.
   Reaction times on the results screen are measured from the player's taps.

WebStorm's inspections were used as a second reviewer (24 → 3 findings, including one real CSS bug).
