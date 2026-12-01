import { makeRng } from './rng.ts'
import { SIGILS } from './sigils.ts'
import { type GameConfig, roundStartMs } from './config.ts'

/** One scheduled appearance of a sigil. The schedule never depends on what the player does. */
export interface Spawn {
  idx: number
  round: number
  sigil: number
  /** absolute series time in ms */
  at: number
  lifetimeMs: number
  /** normalised playfield position: x in [0,1] of width, y in [0,1] of height */
  x: number
  y: number
  /** true if this is the sigil's first-ever appearance in the series */
  debut: boolean
}

export interface Schedule {
  seed: string
  spawns: Spawn[]
  /** sigil ids introduced in each round */
  introduced: number[][]
}

const ASPECT = 16 / 9
const X_MIN = 0.07, X_MAX = 0.93, Y_MIN = 0.2, Y_MAX = 0.8

/**
 * Build the full, deterministic spawn list for a series.
 * Guarantees (tested): no two copies of the same sigil are on screen together; at most `maxAlive`
 * targets overlap in time; targets that overlap in time do not overlap in space.
 */
export function buildSchedule(seed: string, cfg: GameConfig): Schedule {
  const rng = makeRng(`once:${seed}`)
  const order = rng.shuffle(SIGILS.map(s => s.id))
  const need = cfg.rounds.reduce((n, r) => n + r.newSigils, 0)
  if (need > order.length) throw new Error(`config needs ${need} sigils, only ${order.length} exist`)

  const spawns: Spawn[] = []
  const introduced: number[][] = []
  const seen: number[] = []
  let cursor = 0

  cfg.rounds.forEach((rule, round) => {
    const fresh = order.slice(cursor, cursor + rule.newSigils)
    cursor += rule.newSigils
    introduced.push(fresh)

    const bag: number[] = []
    for (const s of fresh) for (let k = 0; k < rule.appearances; k++) bag.push(s)
    const older = rng.shuffle([...seen])
    for (let k = 0; k < rule.carryOver && older.length; k++) bag.push(older[k % older.length])

    // order the bag so that each new sigil's debut tends to come early, and copies are spread out
    let seq = arrange(bag, fresh, rng)

    const start = roundStartMs(cfg, round)
    const usable = cfg.roundMs - rule.lifetimeMs
    const step = usable / seq.length
    // concurrency check: with this step, how many alive at once?
    const alive = Math.ceil(rule.lifetimeMs / step)
    if (alive > rule.maxAlive) {
      // too dense: drop carry-over copies from the end until it fits
      const maxCount = Math.floor((usable * rule.maxAlive) / rule.lifetimeMs)
      seq = seq.slice(0, Math.max(maxCount, fresh.length))
    }
    const realStep = usable / seq.length
    const placed: Spawn[] = []
    seq.forEach((sigil, i) => {
      const jitter = (rng.next() - 0.5) * realStep * 0.5
      let at = Math.round(start + 200 + i * realStep + jitter)
      if (placed.length) at = Math.max(at, placed[placed.length - 1].at + 1)
      // enforce: at most maxAlive on screen, never two copies of one sigil at once
      for (;;) {
        const live = placed.filter(p => p.at + p.lifetimeMs > at)
        const same = live.filter(p => p.sigil === sigil)
        if (live.length < rule.maxAlive && !same.length) break
        const blockers = same.length ? same : live
        at = Math.min(...blockers.map(p => p.at + p.lifetimeMs)) + (same.length ? 60 : 1)
      }
      if (at + rule.lifetimeMs > start + cfg.roundMs) return // no room left in this game
      const live = placed.filter(p => p.at + p.lifetimeMs > at)
      const { x, y } = place(live, cfg.radius, rng)
      placed.push({ idx: 0, round, sigil, at, lifetimeMs: rule.lifetimeMs, x, y, debut: false })
    })
    spawns.push(...placed)
    for (const s of fresh) seen.push(s)
  })

  spawns.sort((a, b) => a.at - b.at)
  spawns.forEach((s, i) => (s.idx = i))
  const first = new Set<number>()
  for (const sp of spawns) { sp.debut = !first.has(sp.sigil); first.add(sp.sigil) }
  return { seed, spawns, introduced }
}

/** Spread copies apart: greedy pick avoiding the last few sigils; debuts of new sigils weighted early. */
function arrange(bag: number[], fresh: number[], rng: ReturnType<typeof makeRng>): number[] {
  const pool = rng.shuffle([...bag])
  const out: number[] = []
  const debuted = new Set<number>()
  while (pool.length) {
    const recent = out.slice(-4)
    // prefer a sigil that has not debuted yet in the first half
    let pick = -1
    if (out.length < bag.length * 0.55) pick = pool.findIndex(s => fresh.includes(s) && !debuted.has(s) && !recent.includes(s))
    if (pick < 0) pick = pool.findIndex(s => !recent.includes(s))
    if (pick < 0) pick = 0
    const [s] = pool.splice(pick, 1)
    debuted.add(s)
    out.push(s)
  }
  return out
}

function place(live: Spawn[], r: number, rng: ReturnType<typeof makeRng>): { x: number; y: number } {
  let best = { x: 0.5, y: 0.5 }, bestD = -1
  for (let tries = 0; tries < 40; tries++) {
    const x = X_MIN + rng.next() * (X_MAX - X_MIN)
    const y = Y_MIN + rng.next() * (Y_MAX - Y_MIN)
    let d = Infinity
    for (const p of live) d = Math.min(d, Math.hypot((p.x - x) * ASPECT, p.y - y))
    if (d > r * 3.2) return { x, y }
    if (d > bestD) { bestD = d; best = { x, y } }
  }
  return best
}

export const PLAYFIELD_ASPECT = ASPECT
