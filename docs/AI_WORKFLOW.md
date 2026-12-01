# AI workflow story: building ONCE

Bonus-prize write-up. It describes, as it happened, how an AI coding agent and JetBrains WebStorm were used together.

## Setup
- **Agent:** Grok Bot, an AI agent working in a Linux terminal for the project owner (Shine Gupta). It wrote most
  of the code, the tests and the docs, and recorded the demo.
- **JetBrains:** WebStorm 2026.3.0.1 run headless (`inspect.sh`) with a committed inspection profile. There was no
  interactive IDE session, and Junie/Air haven't been used yet because they need a JetBrains sign-in
  (see [JETBRAINS.md](JETBRAINS.md)).

## What worked
1. **Pure core first.** The agent wrote the rules engine (`src/core`) as pure, seeded TypeScript before any
   pixels, then wrote tests for it. Two of those tests failed on the first run and exposed real design bugs:
   - the schedule could put **4 targets on screen when the cap was 3**, because random jitter bunched spawns;
   - jumping the clock skipped the "game 2 starts" event.

   Both were fixed in the engine (spawn-time enforcement loop, and catch-up of every crossed round), not patched in
   the UI.
2. **Bots as a balance instrument.** Scripted bots (`src/core/bot.ts`) play the same engine. The first balance run
   showed the casual bot's median at **435 with p10 = 0**: the −250 repeat penalty made first-time players finish
   at zero. The penalty was cut to −150, and the casual median became 1,763. That is the only reason the number is
   what it is.
3. **The real browser as the test.** `scripts/e2e.py` drives the built game in headless Chrome with real mouse
   clicks, including deliberate repeats. It plays a full series, enters initials, checks the board on the attract
   screen and opens the operator panel, failing on any console error. The same harness records the demo video.
4. **WebStorm as the second reviewer.** The first inspection run found an invalid CSS `font` shorthand. Browsers
   drop invalid declarations silently, so the key hint had been rendering in the wrong font, and nobody, human or
   agent, had noticed in the screenshots. It also pushed us to move the operator panel markup into a static
   `<template>`.

## What didn't
- Headless WebStorm on a cold index reports dozens of false "unused selector" warnings. We learned to run it twice
  and keep the warm-index run, and we say so in the docs instead of hiding it.
- The agent's first tray layout was too small to read at booth distance. A screenshot review caught it, and the
  slots grew by 35%.

## Numbers you can check
- 13 automated tests (`npm test`); schedule invariants checked over 60 seeds × 2 configs.
- WebStorm findings: 24 → 3 (all three documented false positives).
- e2e: 1 full scripted series per CI-equivalent local run, 0 console errors.
