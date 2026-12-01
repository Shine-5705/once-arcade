# Game design notes

## The one rule
**Hit every sigil once. Never twice.** A sigil you hit is *burned* for the rest of the series. Burned sigils keep
coming back, and hitting one again costs 150 points and your streak. The idea comes from Fearless Draft in pro
esports, where a champion used once can't be picked again later in the series. ONCE turns that rule into a reflex
and memory game that anyone can learn in five seconds.

## Structure (standard run: 55 seconds)
| | Game 1 | Game 2 | Game 3 |
|---|---|---|---|
| New sigils | 8 | 8 | 8 |
| Appearances of each new sigil | 3 | 3 | 3 |
| Carry-over appearances of older sigils | 0 | 8 | 14 |
| Target lifetime | 1.50 s | 1.25 s | 1.05 s |
| Max targets on screen | 3 | 4 | 5 |

- 3 s countdown, three 15 s games, 2.6 s cards between games. A **quick** mode (40 s) is there for busy booths.
- Older sigils that you **missed** come back as second chances, and the ones you **burned** come back as traps. So
  the same schedule plays differently depending on what you did earlier, just like a Fearless series.
- The burn tray at the bottom shows what you've burned, grouped by the game each sigil joined. When you repeat a
  sigil, its tray slot flashes red, so you learn the rule by playing.

## Scoring
- Clean hit: `(100 + speed bonus up to 100) × multiplier`. The multiplier rises by 0.25 every 4 clean hits in a
  row, up to ×3.
- Repeat: −150 (score never goes below 0), and the streak resets.
- A fresh sigil that times out resets the streak. Leaving a trap alone is free (counted as "traps left alone").

## Fairness
The spawn schedule is a pure function of the seed (`src/core/schedule.ts`), so everyone who plays on the same day
(or the same operator session code) gets the identical series, and the booth board is a fair comparison. Tests
check over 60 seeds that:
- the same seed gives the same schedule;
- all 24 sigils debut, each in its own game;
- no two copies of one sigil are on screen at once;
- concurrency never exceeds the per-game cap;
- targets on screen at the same time never overlap.

## Balance (scripted bots, not people)
`node scripts/simulate.ts 200` runs three scripted bot profiles over 200 seeds. These are tuning tools, **not** a
model of human players. Latest run, median score [p10–p90]:

| bot | reaction | forgets a burn | median [p10–p90] |
|---|---|---|---|
| sharp | 330 ± 70 ms | 4% | 4,611 [3,901–5,729] |
| demo (attract mode) | 420 ± 120 ms | 12% | 3,119 [2,639–3,678] |
| casual | 560 ± 160 ms | 22% | 1,763 [1,171–2,417] |

The cosmetic title on the results screen (Cirrus → Stratus → Cumulus → Thunderhead → Stratosphere) uses thresholds
of 1,500 / 2,500 / 3,500 / 4,500, which were picked to spread these bot runs. We'll recalibrate them from real
booth play.

## Assets
Everything is original: the sigils are drawn in code (6 outlines × 4 inner marks, each mark also has its own colour
so the set stays readable for colour-blind players) and all sound is synthesised with WebAudio. No fonts, images,
music or game IP from third parties. The game doesn't use or imitate any Riot Games title, art or names.
