import test from 'node:test'
import assert from 'node:assert/strict'
import { makeRng, hashString } from '../src/core/rng.ts'
import { SIGILS } from '../src/core/sigils.ts'
import { DEFAULT_CONFIG, quickConfig, roundStartMs } from '../src/core/config.ts'
import { buildSchedule, PLAYFIELD_ASPECT } from '../src/core/schedule.ts'
import { Game, SCORE, comboMult } from '../src/core/game.ts'
import { Bot, BOTS, simulate } from '../src/core/bot.ts'
import { addEntry, cleanInitials, forDay, rankFor, toCsv, type Entry } from '../src/core/board.ts'

const SEEDS = Array.from({ length: 60 }, (_, i) => `2026-12-${String((i % 28) + 1).padStart(2, '0')}:${i}`)

test('rng is deterministic per seed', () => {
  const a = makeRng('x'), b = makeRng('x'), c = makeRng('y')
  const sa = [a.next(), a.next(), a.next()], sb = [b.next(), b.next(), b.next()]
  assert.deepEqual(sa, sb)
  assert.notDeepEqual(sa, [c.next(), c.next(), c.next()])
  assert.equal(hashString('abc'), hashString('abc'))
})

test('24 unique sigils; every pair differs in shape or mark', () => {
  assert.equal(SIGILS.length, 24)
  const keys = new Set(SIGILS.map(s => `${s.shape}/${s.mark}`))
  assert.equal(keys.size, 24)
  assert.equal(new Set(SIGILS.map(s => s.name)).size, 24)
})

for (const [name, cfg] of [['default', DEFAULT_CONFIG], ['quick', quickConfig()]] as const) {
  test(`schedule invariants hold over 60 seeds (${name})`, () => {
    for (const seed of SEEDS) {
      const s = buildSchedule(seed, cfg)
      assert.deepEqual(buildSchedule(seed, cfg), s, 'same seed -> same schedule')
      assert.equal(new Set(s.introduced.flat()).size, 24)
      for (let i = 0; i < s.spawns.length; i++) {
        const a = s.spawns[i]
        assert.equal(a.idx, i)
        const rs = roundStartMs(cfg, a.round)
        assert.ok(a.at >= rs && a.at + a.lifetimeMs <= rs + cfg.roundMs + 200, `spawn inside its game (${seed} #${i})`)
        assert.ok(a.x > 0 && a.x < 1 && a.y > 0 && a.y < 1)
        const overlapping = s.spawns.filter(b => b !== a && b.at < a.at + a.lifetimeMs && a.at < b.at + b.lifetimeMs)
        const simultaneous = s.spawns.filter(b => b.at <= a.at && a.at < b.at + b.lifetimeMs).length
        assert.ok(simultaneous <= cfg.rounds[a.round].maxAlive, `concurrency ${simultaneous} (${seed} #${i})`)
        for (const b of overlapping) assert.notEqual(b.sigil, a.sigil, `same sigil twice on screen (${seed})`)
      }
      // every sigil debuts exactly once
      assert.equal(s.spawns.filter(x => x.debut).length, 24)
      // a sigil's first appearance is in the round that introduced it
      s.introduced.forEach((ids, r) => ids.forEach(id => assert.equal(s.spawns.find(x => x.sigil === id)!.round, r)))
    }
  })
}

test('targets alive at the same time rarely overlap in space', () => {
  let pairs = 0, close = 0
  for (const seed of SEEDS) {
    const s = buildSchedule(seed, DEFAULT_CONFIG)
    for (const a of s.spawns) for (const b of s.spawns) {
      if (a.idx >= b.idx || !(b.at < a.at + a.lifetimeMs && a.at < b.at + b.lifetimeMs)) continue
      pairs++
      if (Math.hypot((a.x - b.x) * PLAYFIELD_ASPECT, a.y - b.y) < DEFAULT_CONFIG.radius * 2) close++
    }
  }
  assert.ok(pairs > 0)
  assert.equal(close, 0, `${close}/${pairs} overlapping pairs`)
})

test('first hit scores, second hit of the same sigil is a repeat penalty, burns carry across games', () => {
  const g = new Game('rules-test')
  const sp = g.schedule.spawns
  const first = sp[0]
  const second = sp.find(s => s.sigil === first.sigil && s.idx > first.idx)!
  g.update(first.at)
  const e1 = g.tap(first.x, first.y, first.at + 100)
  assert.equal(e1.kind, 'hit')
  if (e1.kind === 'hit') {
    assert.equal(e1.reactionMs, 100)
    assert.equal(e1.points, SCORE.base + Math.round(SCORE.speedMax * (1 - 100 / first.lifetimeMs)))
  }
  const before = g.score
  for (let t = first.at + 100; t < second.at; t += 16) g.update(t)
  const e2 = g.tap(second.x, second.y, second.at + 50)
  assert.equal(e2.kind, 'repeat')
  assert.equal(g.score, Math.max(0, before - SCORE.repeatPenalty))
  assert.equal(g.streak, 0)
  // a later-game copy of a burned sigil is still a trap
  const later = sp.find(s => s.sigil === first.sigil && s.round > first.round)
  if (later) {
    for (let t = second.at; t < later.at; t += 16) g.update(t)
    assert.equal(g.tap(later.x, later.y, later.at + 30).kind, 'repeat')
  }
})

test('tapping empty space is a whiff; missing a fresh target breaks the streak', () => {
  const g = new Game('whiff-test')
  const s0 = g.schedule.spawns[0]
  assert.equal(g.tap(0.01, 0.01, s0.at).kind, 'whiff')
  g.tap(s0.x, s0.y, s0.at + 10)
  assert.equal(g.streak, 1)
  const fresh = g.schedule.spawns.find(s => s.sigil !== s0.sigil)!
  g.update(fresh.at + fresh.lifetimeMs + 1)
  assert.ok(g.events.some(e => e.kind === 'expired' && e.wasFresh))
  assert.equal(g.streak, 0)
})

test('combo multiplier steps and caps', () => {
  assert.equal(comboMult(0), 1)
  assert.equal(comboMult(3), 1)
  assert.equal(comboMult(4), 1.25)
  assert.equal(comboMult(1000), SCORE.combo.cap)
})

test('same seed + same bot = identical result (fair daily board)', () => {
  const run = () => simulate(new Game('2026-12-01'), new Bot(BOTS.demo, 'b')).stats()
  assert.deepEqual(run(), run())
})

test('bot balance: sharper play scores higher; nobody can burn more than 24', () => {
  let sharp = 0, casual = 0
  for (const seed of SEEDS.slice(0, 20)) {
    const a = simulate(new Game(seed), new Bot(BOTS.sharp, seed)).stats()
    const b = simulate(new Game(seed), new Bot(BOTS.casual, seed)).stats()
    assert.ok(a.burned <= 24 && b.burned <= 24)
    sharp += a.score; casual += b.score
  }
  assert.ok(sharp > casual)
})

test('game ends exactly once and phases progress', () => {
  const g = new Game('end')
  assert.equal(g.phase(0), 'intro')
  assert.equal(g.phase(DEFAULT_CONFIG.introMs + 10), 'play')
  assert.equal(g.phase(DEFAULT_CONFIG.introMs + DEFAULT_CONFIG.roundMs + 10), 'gap')
  g.update(g.length + 5); g.update(g.length + 500)
  assert.equal(g.events.filter(e => e.kind === 'end').length, 1)
  assert.deepEqual(g.events.filter(e => e.kind === 'round').map(e => (e as { round: number }).round), [0, 1, 2])
})

test('leaderboard: initials filter, ranking, per-day view, csv', () => {
  assert.equal(cleanInitials('ab1c'), 'ABC')
  assert.equal(cleanInitials('ab'), null)
  assert.equal(cleanInitials('ass'), null)
  const mk = (i: string, score: number, day: string, at: string): Entry => ({ initials: i, score, burned: 10, repeats: 1, avgReactionMs: 400, day, seed: day, at })
  let list: Entry[] = []
  list = addEntry(list, mk('AAA', 100, 'd1', '1'))
  list = addEntry(list, mk('BBB', 300, 'd1', '2'))
  list = addEntry(list, mk('CCC', 200, 'd2', '3'))
  assert.deepEqual(list.map(e => e.initials), ['BBB', 'CCC', 'AAA'])
  assert.deepEqual(forDay(list, 'd1').map(e => e.initials), ['BBB', 'AAA'])
  assert.equal(rankFor(forDay(list, 'd1'), 150), 2)
  assert.equal(toCsv(list).split('\n')[1], '1,BBB,300,10,1,400,d1,d1,2')
})

test('per-game breakdown matches hits and repeats; its points never exceed the final score', () => {
  const g = simulate(new Game('breakdown'), new Bot(BOTS.sharp, 'x'))
  const st = g.stats()
  const sum = st.perRound.reduce((a, r) => a + r.points, 0)
  assert.equal(st.perRound.reduce((a, r) => a + r.hits, 0), st.burned)
  assert.equal(st.perRound.reduce((a, r) => a + r.repeats, 0), st.repeats)
  assert.ok(sum <= st.score + 1e-9 || sum === st.score)
})
