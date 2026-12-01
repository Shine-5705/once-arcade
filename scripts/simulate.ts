// Balance check with scripted bots (NOT real players): node scripts/simulate.ts [seeds=200]
import { Game } from '../src/core/game.ts'
import { Bot, BOTS, simulate } from '../src/core/bot.ts'
import { DEFAULT_CONFIG } from '../src/core/config.ts'
import { buildSchedule } from '../src/core/schedule.ts'

const n = Number(process.argv[2] ?? 200)
const seeds = Array.from({ length: n }, (_, i) => `sim-${i}`)
const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const perRound = DEFAULT_CONFIG.rounds.map((_, r) => seeds.map(sd => buildSchedule(sd, DEFAULT_CONFIG).spawns.filter(s => s.round === r).length))
console.log(`seeds: ${n}`)
console.log('spawns per game (min/median/max):', perRound.map(a => `${Math.min(...a)}/${q(a, 0.5)}/${Math.max(...a)}`).join('  '))
const out: Record<string, unknown> = {}
for (const [name, p] of Object.entries(BOTS)) {
  const st = seeds.map(sd => simulate(new Game(sd), new Bot(p, sd)).stats())
  const sc = st.map(s => s.score)
  const row = {
    profile: p,
    score_p10_p50_p90: [q(sc, 0.1), q(sc, 0.5), q(sc, 0.9)],
    burned_median: q(st.map(s => s.burned), 0.5),
    repeats_median: q(st.map(s => s.repeats), 0.5),
  }
  out[name] = row
  console.log(name.padEnd(7), JSON.stringify(row))
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out))
