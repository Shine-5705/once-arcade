import { type GameConfig, DEFAULT_CONFIG, roundStartMs, seriesLengthMs } from './config.ts'
import { buildSchedule, type Schedule, type Spawn, PLAYFIELD_ASPECT } from './schedule.ts'

export const SCORE = {
  base: 100,
  /** up to this many extra points for a fast hit */
  speedMax: 100,
  repeatPenalty: 150,
  /** multiplier grows by `step` every `every` clean hits, capped at `cap` */
  combo: { every: 4, step: 0.25, cap: 3 },
} as const

export type GameEvent =
  | { kind: 'hit'; at: number; spawn: Spawn; points: number; reactionMs: number; mult: number; streak: number }
  | { kind: 'repeat'; at: number; spawn: Spawn; points: number; burnedInRound: number }
  | { kind: 'expired'; at: number; spawn: Spawn; wasFresh: boolean }
  | { kind: 'whiff'; at: number; x: number; y: number }
  | { kind: 'round'; at: number; round: number }
  | { kind: 'end'; at: number }

export type Phase = 'intro' | 'play' | 'gap' | 'done'

export interface Stats {
  score: number
  burned: number
  totalSigils: number
  repeats: number
  whiffs: number
  missedFresh: number
  dodged: number
  bestStreak: number
  /** mean ms from spawn to a clean hit (null if no clean hits) */
  avgReactionMs: number | null
  /** clean hits / all taps */
  accuracy: number | null
  /** per game (round): points gained/lost, clean hits, repeats */
  perRound: { points: number; hits: number; repeats: number }[]
}

export function comboMult(streak: number): number {
  const c = SCORE.combo
  return Math.min(c.cap, 1 + c.step * Math.floor(streak / c.every))
}

/**
 * The whole rules engine. Deterministic: given the same seed and the same timed inputs it
 * produces the same events and score. Rendering and input live elsewhere.
 */
export class Game {
  readonly cfg: GameConfig
  readonly schedule: Schedule
  /** sigil id -> round in which the player burned it */
  readonly burned = new Map<number, number>()
  readonly events: GameEvent[] = []
  score = 0
  streak = 0
  bestStreak = 0
  private resolved = new Set<number>()
  private cursorExpire = 0
  private now = 0
  private lastRound = -1
  private ended = false
  private reactions: number[] = []

  constructor(seed: string, cfg: GameConfig = DEFAULT_CONFIG) {
    this.cfg = cfg
    this.schedule = buildSchedule(seed, cfg)
  }

  get length(): number { return seriesLengthMs(this.cfg) }
  get time(): number { return this.now }

  phase(t = this.now): Phase {
    if (t >= this.length) return 'done'
    if (t < this.cfg.introMs) return 'intro'
    const r = this.round(t)
    return t < roundStartMs(this.cfg, r) + this.cfg.roundMs ? 'play' : 'gap'
  }

  round(t = this.now): number {
    const k = Math.floor((t - this.cfg.introMs) / (this.cfg.roundMs + this.cfg.gapMs))
    return Math.max(0, Math.min(this.cfg.rounds.length - 1, k))
  }

  /** ms left in the current game (round), 0 during gaps */
  roundLeft(t = this.now): number {
    if (this.phase(t) !== 'play') return 0
    return roundStartMs(this.cfg, this.round(t)) + this.cfg.roundMs - t
  }

  /** advance the clock; emits round/expired/end events */
  update(t: number): GameEvent[] {
    const out: GameEvent[] = []
    this.now = Math.max(this.now, t)
    const ph = this.phase()
    while (this.lastRound + 1 < this.cfg.rounds.length && this.now >= roundStartMs(this.cfg, this.lastRound + 1)) {
      this.lastRound++
      out.push({ kind: 'round', at: roundStartMs(this.cfg, this.lastRound), round: this.lastRound })
    }
    const sp = this.schedule.spawns
    while (this.cursorExpire < sp.length && sp[this.cursorExpire].at + sp[this.cursorExpire].lifetimeMs <= this.now) {
      const s = sp[this.cursorExpire++]
      if (this.resolved.has(s.idx)) continue
      this.resolved.add(s.idx)
      const wasFresh = !this.burned.has(s.sigil)
      if (wasFresh) this.streak = 0
      out.push({ kind: 'expired', at: s.at + s.lifetimeMs, spawn: s, wasFresh })
    }
    if (ph === 'done' && !this.ended) {
      this.ended = true
      out.push({ kind: 'end', at: this.length })
    }
    this.events.push(...out)
    return out
  }

  /** targets visible at time t */
  alive(t = this.now): Spawn[] {
    const res: Spawn[] = []
    for (const s of this.schedule.spawns) {
      if (s.at > t) break
      if (s.at + s.lifetimeMs > t && !this.resolved.has(s.idx)) res.push(s)
    }
    return res
  }

  isBurned(sigil: number): boolean { return this.burned.has(sigil) }

  /** a tap/click at normalised playfield coords (x of width, y of height) */
  tap(x: number, y: number, t: number): GameEvent {
    this.update(t)
    let best: Spawn | null = null, bestD = Infinity
    for (const s of this.alive()) {
      const d = Math.hypot((s.x - x) * PLAYFIELD_ASPECT, s.y - y)
      if (d <= this.cfg.radius * 1.15 && d < bestD) { best = s; bestD = d }
    }
    let ev: GameEvent
    if (!best || this.phase() !== 'play') {
      ev = { kind: 'whiff', at: this.now, x, y }
    } else {
      this.resolved.add(best.idx)
      if (this.burned.has(best.sigil)) {
        this.streak = 0
        this.score = Math.max(0, this.score - SCORE.repeatPenalty)
        ev = { kind: 'repeat', at: this.now, spawn: best, points: -SCORE.repeatPenalty, burnedInRound: this.burned.get(best.sigil)! }
      } else {
        const reactionMs = this.now - best.at
        const speed = Math.round(SCORE.speedMax * Math.max(0, 1 - reactionMs / best.lifetimeMs))
        const mult = comboMult(this.streak)
        const points = Math.round((SCORE.base + speed) * mult)
        this.burned.set(best.sigil, best.round)
        this.streak++
        this.bestStreak = Math.max(this.bestStreak, this.streak)
        this.score += points
        this.reactions.push(reactionMs)
        ev = { kind: 'hit', at: this.now, spawn: best, points, reactionMs, mult, streak: this.streak }
      }
    }
    this.events.push(ev)
    return ev
  }

  stats(): Stats {
    const count = (k: GameEvent['kind']) => this.events.filter(e => e.kind === k).length
    const hits = count('hit'), repeats = count('repeat'), whiffs = count('whiff')
    const expired = this.events.filter((e): e is Extract<GameEvent, { kind: 'expired' }> => e.kind === 'expired')
    const taps = hits + repeats + whiffs
    return {
      score: this.score,
      burned: this.burned.size,
      totalSigils: this.schedule.introduced.flat().length,
      repeats,
      whiffs,
      missedFresh: expired.filter(e => e.wasFresh).length,
      dodged: expired.filter(e => !e.wasFresh).length,
      bestStreak: this.bestStreak,
      avgReactionMs: this.reactions.length ? Math.round(this.reactions.reduce((a, b) => a + b, 0) / this.reactions.length) : null,
      accuracy: taps ? hits / taps : null,
      perRound: this.cfg.rounds.map((_, r) => {
        const evs = this.events.filter((e): e is Extract<GameEvent, { kind: 'hit' | 'repeat' }> => (e.kind === 'hit' || e.kind === 'repeat') && e.spawn.round === r)
        return {
          points: evs.reduce((a, e) => a + e.points, 0),
          hits: evs.filter(e => e.kind === 'hit').length,
          repeats: evs.filter(e => e.kind === 'repeat').length,
        }
      }),
    }
  }
}
