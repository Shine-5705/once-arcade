/** Tunable game rules. Defaults give a ~55 second session: 3 games of 15 s plus short cards. */
export interface RoundRule {
  /** sigils introduced for the first time in this game */
  newSigils: number
  /** how many times each new sigil appears in this game (1st = points, later = traps) */
  appearances: number
  /** extra appearances of sigils from earlier games (burned ones are traps, missed ones are second chances) */
  carryOver: number
  /** how long a target stays on screen */
  lifetimeMs: number
  /** max targets visible at once */
  maxAlive: number
}

export interface GameConfig {
  introMs: number
  roundMs: number
  gapMs: number
  rounds: RoundRule[]
  /** hit radius as a fraction of playfield height */
  radius: number
}

export const DEFAULT_CONFIG: GameConfig = {
  introMs: 3000,
  roundMs: 15000,
  gapMs: 2600,
  radius: 0.062,
  rounds: [
    { newSigils: 8, appearances: 3, carryOver: 0, lifetimeMs: 1500, maxAlive: 3 },
    { newSigils: 8, appearances: 3, carryOver: 8, lifetimeMs: 1250, maxAlive: 4 },
    { newSigils: 8, appearances: 3, carryOver: 14, lifetimeMs: 1050, maxAlive: 5 },
  ],
}

/** Short sessions for crowded booths. */
export function quickConfig(): GameConfig {
  return { ...DEFAULT_CONFIG, roundMs: 10000, rounds: DEFAULT_CONFIG.rounds.map(r => ({ ...r, appearances: 2, carryOver: Math.round(r.carryOver * 0.6) })) }
}

export function seriesLengthMs(c: GameConfig): number {
  return c.introMs + c.rounds.length * c.roundMs + (c.rounds.length - 1) * c.gapMs
}

export function roundStartMs(c: GameConfig, round: number): number {
  return c.introMs + round * (c.roundMs + c.gapMs)
}
