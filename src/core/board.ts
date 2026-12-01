/** Booth leaderboard: pure functions plus a tiny localStorage adapter. */
export interface Entry {
  initials: string
  score: number
  burned: number
  repeats: number
  avgReactionMs: number | null
  day: string
  seed: string
  at: string
}

const BLOCKED = new Set(['ASS', 'FUK', 'FCK', 'FUC', 'SEX', 'KKK', 'NIG', 'FAG', 'CUM', 'TIT', 'DIK', 'DIC', 'COK', 'JIZ', 'NAZ', 'WTF', 'POO', 'PEE', 'SHT', 'XXX', 'HOE', 'PUS', 'VAG', 'GOD'])

export function cleanInitials(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3)
  if (s.length !== 3 || BLOCKED.has(s)) return null
  return s
}

export function addEntry(list: Entry[], e: Entry, cap = 500): Entry[] {
  return [...list, e].sort(byScore).slice(0, cap)
}

function byScore(a: Entry, b: Entry): number {
  return b.score - a.score || a.at.localeCompare(b.at)
}

export function forDay(list: Entry[], day: string): Entry[] {
  return list.filter(e => e.day === day).sort(byScore)
}

/** 1-based rank a score would get on a list (ties rank below earlier entries) */
export function rankFor(list: Entry[], score: number): number {
  return list.filter(e => e.score >= score).length + 1
}

export function toCsv(list: Entry[]): string {
  const head = 'rank,initials,score,burned,repeats,avg_reaction_ms,day,seed,at'
  const rows = list.map((e, i) => [i + 1, e.initials, e.score, e.burned, e.repeats, e.avgReactionMs ?? '', e.day, e.seed, e.at].join(','))
  return [head, ...rows].join('\n') + '\n'
}

export interface Store { get(): Entry[]; set(list: Entry[]): void }

export function localStore(key = 'once.board.v1'): Store {
  return {
    get() {
      try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
    },
    set(list) { localStorage.setItem(key, JSON.stringify(list)) },
  }
}
