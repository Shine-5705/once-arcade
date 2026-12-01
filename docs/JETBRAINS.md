# How JetBrains tools were used

The hackathon requires at least one JetBrains tool. This file says exactly what was done and what was not.

## Done: WebStorm 2026.3.0.1 code inspections (headless)

- WebStorm 2026.3.0.1 (build 263.7307.348) was installed on the Linux build machine. Its command-line inspector
  (`bin/inspect.sh`) was run over `src/` with the inspection profile committed in
  `.idea/inspectionProfiles/Project_Default.xml`. Wrapper: `WEBSTORM_HOME=/path/to/WebStorm scripts/jetbrains-inspect.sh`.
- **First run, 1 Dec 2026: 24 findings.** Full list: [`jetbrains/inspection-baseline/SUMMARY.txt`](jetbrains/inspection-baseline/SUMMARY.txt).
  What we changed because of it:
  - **A real CSS bug.** `font: 600 12px/1 inherit` on the `SPACE` key hint is an invalid shorthand, so browsers
    dropped the whole declaration and the hint rendered in a fallback monospace font (visible in our first
    screenshots). Replaced with explicit `font-*` properties.
  - Unused `.ghost` button style: removed.
  - `Renderer.ctx` (and the tray-pulse map) made `readonly`.
  - Template-literal attribute interpolation (`<input ${cond ? 'checked' : ''}>`) flagged as an unknown attribute.
    The operator panel markup moved into a static `<template>` in `index.html`, and its state is now set from code.
  - Comment wording: Grazie spelling/grammar notes (mixed British/American spelling, "55-second" hyphen) fixed.
  - The other selector warnings were false positives at the time (classes used in `innerHTML` strings).
- **Latest run: 3 findings, all false positives**: `.me` (class added conditionally in a template string), `.op`
  (assigned through `el.className`) and `.danger` (used inside the `<template>`). Report:
  [`jetbrains/inspection-latest/`](jetbrains/inspection-latest/).
- Honest note on the tool: on a cold index the headless inspector over-reports unused CSS selectors (one cold run
  listed 62). We only record runs made on a warm index, and we compared two consecutive runs before keeping one.
- `.idea/` also holds shared npm run configurations: `dev`, `test`, `simulate`, `build`.

## Prepared but not yet done: Junie / JetBrains Air

`.junie/guidelines.md` holds the project rules for agent work (pure deterministic core, original assets only, no
invented player statistics, checks to pass before finishing). **No Junie or Air session has been run yet**,
because both need a JetBrains account sign-in. If the team runs one, commit its output and update this section.
Don't claim it before then.

## Who did what

- Most of the code was written by an AI coding agent (Grok Bot) working in a terminal for the project owner.
- WebStorm supplied static analysis and the committed project configuration described above.
