import { makeRng } from './rng.ts'
import type { Game } from './game.ts'

export interface BotProfile {
  /** mean reaction time in ms and its spread */
  reactMs: number
  jitterMs: number
  /** chance of forgetting that a sigil is burned (taps a trap) */
  forget: number
  /** chance of ignoring a fresh target */
  hesitate: number
}

export const BOTS: Record<string, BotProfile> = {
  demo: { reactMs: 420, jitterMs: 120, forget: 0.12, hesitate: 0.12 },
  sharp: { reactMs: 330, jitterMs: 70, forget: 0.04, hesitate: 0.04 },
  casual: { reactMs: 560, jitterMs: 160, forget: 0.22, hesitate: 0.25 },
}

/**
 * A scripted player used for the attract-mode demo and for balance simulation.
 * Decides once per spawn whether and when to tap it. Not a model of real people.
 */
export class Bot {
  private plan = new Map<number, number | null>()
  private readonly rng: ReturnType<typeof makeRng>
  private readonly p: BotProfile
  constructor(p: BotProfile, seed: string) {
    this.p = p
    this.rng = makeRng(`bot:${seed}`)
  }

  /** returns taps (x, y) the bot performs up to time t */
  step(g: Game, t: number): { x: number; y: number }[] {
    const taps: { x: number; y: number }[] = []
    for (const s of g.alive(t)) {
      if (!this.plan.has(s.idx)) {
        const burned = g.isBurned(s.sigil)
        const wants = burned ? this.rng.next() < this.p.forget : this.rng.next() >= this.p.hesitate
        const delay = this.p.reactMs + (this.rng.next() * 2 - 1) * this.p.jitterMs
        this.plan.set(s.idx, wants ? s.at + Math.max(150, delay) : null)
      }
      const when = this.plan.get(s.idx)
      if (when != null && when <= t) {
        this.plan.set(s.idx, null)
        taps.push({ x: s.x, y: s.y })
      }
    }
    return taps
  }
}

/** Run a whole series with a bot at a fixed frame step; returns the finished game. */
export function simulate(g: Game, bot: Bot, frameMs = 16): Game {
  for (let t = 0; t <= g.length + frameMs; t += frameMs) {
    for (const tap of bot.step(g, t)) g.tap(tap.x, tap.y, t)
    g.update(t)
  }
  return g
}
