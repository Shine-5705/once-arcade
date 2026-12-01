import './style.css'
import { Game, comboMult, type GameEvent, type Stats } from './core/game.ts'
import { DEFAULT_CONFIG, quickConfig, type GameConfig } from './core/config.ts'
import { Bot, BOTS } from './core/bot.ts'
import { addEntry, cleanInitials, forDay, rankFor, toCsv, localStore, type Entry } from './core/board.ts'
import { localDay } from './core/rng.ts'
import { Renderer, sigilDataUrl } from './render.ts'
import { Sfx } from './audio.ts'

// ---------- settings ----------
interface Settings { mode: 'daily' | 'session'; session: string; length: 'standard' | 'quick'; sound: boolean; reducedMotion: boolean; idleSec: number }
const SETTINGS_KEY = 'once.settings.v1'
const defaults: Settings = { mode: 'daily', session: 'BOOTH', length: 'standard', sound: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, idleSec: 30 }
function loadSettings(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') } } catch { return { ...defaults } }
}
const settings = loadSettings()
const params = new URLSearchParams(location.search)
if (params.get('quick') === '1') settings.length = 'quick'
const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))

const cfg = (): GameConfig => (settings.length === 'quick' ? quickConfig() : DEFAULT_CONFIG)
const today = () => localDay()
function currentSeed(): string {
  const forced = params.get('seed')
  if (forced) return forced
  return settings.mode === 'daily' ? today() : `${today()}:${settings.session.toUpperCase()}`
}

// ---------- singletons ----------
const canvas = document.getElementById('stage') as HTMLCanvasElement
const overlay = document.getElementById('overlay')!
const hud = document.getElementById('hud')!
const $ = (id: string) => document.getElementById(id)!
const renderer = new Renderer(canvas)
renderer.reducedMotion = settings.reducedMotion
const sfx = new Sfx()
sfx.enabled = settings.sound
const store = localStore()
let board: Entry[] = store.get()
addEventListener('resize', () => renderer.resize())

type Screen = 'attract' | 'howto' | 'play' | 'results'
let screen: Screen = 'attract'
let game: Game | null = null
let startedAt = 0
let demo: { game: Game; bot: Bot; t0: number } | null = null
let demoRun = 0
let lastInput = performance.now()
let lastStats: Stats | null = null
let savedAt: string | null = null

const html = (s: string) => { overlay.innerHTML = s }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const fmt = (n: number) => n.toLocaleString('en-US')

function todaysBoard(): Entry[] {
  const seed = currentSeed()
  return forDay(board, today()).filter(e => e.seed === seed)
}

function boardHtml(list: Entry[], highlightAt: string | null, n = 8): string {
  if (!list.length) return `<div class="empty">No scores yet today.<br/>Be the first name on the board.</div>`
  return `<ol class="board">${list.slice(0, n).map((e, i) => `<li class="${e.at === highlightAt ? 'me' : ''}"><span class="r">${i + 1}</span><span class="n">${esc(e.initials)}</span><span>${fmt(e.score)}</span></li>`).join('')}</ol>`
}

function brand(extra = '') {
  return `<div class="brand"><img src="./favicon.svg" alt=""/>ONCE <small>a 60-second booth game</small></div>${extra}`
}

// ---------- screens ----------
function showAttract() {
  screen = 'attract'
  game = null
  hud.hidden = true
  savedAt = null
  startDemo()
  const list = todaysBoard()
  const len = settings.length === 'quick' ? '40 s' : '55 s'
  html(`<div class="screen attract">${brand('<div class="demo-tag">DEMO PLAYING</div>')}
    <div class="hero">
      <h1>Hit every sigil once.<br/><span>Never twice.</span></h1>
      <p>Three fast games. Every sigil you hit is burned for the rest of the series, so hitting it again costs you. Keep your streak, beat the board.</p>
      <button class="cta pulse" id="play">Tap to play <kbd>SPACE</kbd></button>
      <div class="meta"><span>Today's pattern <b>${esc(currentSeed())}</b></span><span>Everyone plays the same series today</span><span>${len} per run</span></div>
    </div>
    <div class="panel"><h3><span>Today's board</span><span>${list.length} ${list.length === 1 ? 'run' : 'runs'}</span></h3>${boardHtml(list, null)}</div>
  </div>`)
  $('play').addEventListener('click', e => { e.stopPropagation(); showHowto() })
}

function showHowto() {
  screen = 'howto'
  sfx.unlock()
  const imgs = [sigilDataUrl(9), sigilDataUrl(9, 144, '#fb7185'), sigilDataUrl(18)]
  html(`<div class="screen">${brand()}<div class="howto">
    <h2>One rule: never hit the same sigil twice.</h2>
    <div class="rules">
      <div class="panel rule"><img src="${imgs[0]}" alt=""/><div><div class="k">First hit</div><div class="t good">Points + speed bonus</div><div class="d">Faster hits score more. Clean hits in a row raise your multiplier up to ×3.</div></div></div>
      <div class="panel rule"><img src="${imgs[1]}" alt=""/><div><div class="k">Same sigil again</div><div class="t bad">−150 and streak lost</div><div class="d">Burned sigils keep coming back as traps. Let them fade out on their own.</div></div></div>
      <div class="panel rule"><img src="${imgs[2]}" alt=""/><div><div class="k">Games 2 and 3</div><div class="t">Burns carry over</div><div class="d">Eight new sigils join each game. Everything you burned stays burned. The tray shows your burns.</div></div></div>
    </div>
    <div class="row"><button class="cta" id="go">Start <kbd>SPACE</kbd></button><span>starts in <b id="auto">8</b> s</span></div>
  </div></div>`)
  $('go').addEventListener('click', e => { e.stopPropagation(); startGame() })
  let n = 8
  const iv = setInterval(() => {
    if (screen !== 'howto') return clearInterval(iv)
    n--
    const a = document.getElementById('auto')
    if (a) a.textContent = String(n)
    if (n <= 0) { clearInterval(iv); startGame() }
  }, 1000)
}

function startGame() {
  if (screen === 'play') return
  screen = 'play'
  demo = null
  game = new Game(currentSeed(), cfg())
  startedAt = performance.now()
  hud.hidden = false
  html(`<div class="screen passive center-card" id="card"></div>`)
  lastCount = -1
  lastPhase = ''
}

function showResults(st: Stats) {
  screen = 'results'
  hud.hidden = true
  lastStats = st
  const list = todaysBoard()
  const rank = rankFor(list, st.score)
  const pct = (v: number | null) => (v == null ? 'n/a' : `${Math.round(v * 100)}%`)
  html(`<div class="screen results">${brand()}
    <div>
      <div class="k">Final score</div>
      <div class="big">${fmt(st.score)}</div>
      <div class="title-line">${tier(st.score)} · would place <b>#${rank}</b> of ${list.length + 1} today</div>
      <div class="stats">
        <div class="stat"><div class="v">${st.burned}/${st.totalSigils}</div><div class="l">sigils burned</div></div>
        <div class="stat"><div class="v">${st.repeats}</div><div class="l">repeats (−150 each)</div></div>
        <div class="stat"><div class="v">${st.avgReactionMs == null ? 'n/a' : st.avgReactionMs + ' ms'}</div><div class="l">avg reaction, clean hits</div></div>
        <div class="stat"><div class="v">${st.bestStreak}</div><div class="l">best streak</div></div>
        <div class="stat"><div class="v">${st.dodged}</div><div class="l">traps left alone</div></div>
        <div class="stat"><div class="v">${pct(st.accuracy)}</div><div class="l">tap accuracy</div></div>
      </div>
      <div class="rounds">${st.perRound.map((r, i) => `<div><span>Game ${i + 1}</span><b>${r.points >= 0 ? '+' : ''}${fmt(r.points)}</b><em>${r.hits} hits · ${r.repeats} repeats</em></div>`).join('')}</div>
    </div>
    <div class="panel" id="side">${initialsHtml('')}</div>
  </div>`)
  wireInitials('')
}

function tier(score: number): string {
  if (score >= 5000) return 'Stratosphere'
  if (score >= 3500) return 'Thunderhead'
  if (score >= 2000) return 'Cumulus'
  if (score >= 900) return 'Stratus'
  return 'Cirrus'
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
function initialsHtml(v: string, err = '') {
  const slots = [0, 1, 2].map(i => `<div class="slot ${i === v.length ? 'on' : ''}">${esc(v[i] ?? '')}</div>`).join('')
  const keys = LETTERS.split('').map(l => `<button data-k="${l}">${l}</button>`).join('')
  return `<h3><span>Put your initials on the board</span></h3><div class="initials">${slots}</div>
    <div class="keys">${keys}<button data-k="DEL">⌫</button><button class="wide go" data-k="OK">Save</button></div>
    <div class="hint">${err || 'Type or tap three letters. <a href="#" id="skip" style="color:inherit">Skip</a>'}</div>`
}
function wireInitials(v: string, err = '') {
  const side = document.getElementById('side')
  if (!side) return
  side.innerHTML = initialsHtml(v, err)
  side.querySelectorAll<HTMLButtonElement>('button[data-k]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); typeKey(b.dataset.k!) }))
  document.getElementById('skip')?.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); showAttract() })
  entry = v
}
let entry = ''
function typeKey(k: string) {
  if (screen !== 'results' || savedAt) return
  if (k === 'DEL') return wireInitials(entry.slice(0, -1))
  if (k === 'OK') {
    const clean = cleanInitials(entry)
    if (!clean) return wireInitials(entry.length === 3 ? '' : entry, entry.length === 3 ? 'Those initials are not allowed. Try another three.' : 'Three letters, please.')
    const st = lastStats!
    const e: Entry = { initials: clean, score: st.score, burned: st.burned, repeats: st.repeats, avgReactionMs: st.avgReactionMs, day: today(), seed: currentSeed(), at: new Date().toISOString() }
    board = addEntry(board, e)
    store.set(board)
    savedAt = e.at
    const list = todaysBoard()
    const side = document.getElementById('side')!
    side.innerHTML = `<h3><span>Today's board</span><span>#${list.findIndex(x => x.at === e.at) + 1} of ${list.length}</span></h3>${boardHtml(list, e.at, 10)}
      <div class="hint">Next player: tap anywhere. Returning to the start screen in ${settings.idleSec} s.</div>`
    return
  }
  if (/^[A-Z]$/.test(k) && entry.length < 3) wireInitials(entry + k)
}

// ---------- operator panel ----------
function showOperator() {
  if (screen === 'play' || document.querySelector('.op')) return
  const el = document.createElement('div')
  el.className = 'op'
  const today_ = todaysBoard().length
  el.innerHTML = `<div class="panel" role="dialog" aria-label="Operator settings">
    <h2>Booth operator</h2><div class="sub">Shift+O or five quick taps in the top-left corner opens this. Settings stay on this device.</div>
    <label>Pattern <select id="o-mode"><option value="daily">Daily (same for everyone today)</option><option value="session">Session code</option></select></label>
    <label>Session code <input type="text" id="o-session" maxlength="16" value="${esc(settings.session)}"/></label>
    <label>Run length <select id="o-len"><option value="standard">Standard, 55 s</option><option value="quick">Quick, 40 s (busy booth)</option></select></label>
    <label>Sound <input type="checkbox" id="o-sound" ${settings.sound ? 'checked' : ''}/></label>
    <label>Reduced motion <input type="checkbox" id="o-rm" ${settings.reducedMotion ? 'checked' : ''}/></label>
    <label>Back to start after (s) <input type="text" id="o-idle" value="${settings.idleSec}" style="width:70px"/></label>
    <div class="actions">
      <button class="primary" id="o-save">Save and close</button>
      <button id="o-full">Fullscreen</button>
      <button id="o-csv">Export board (CSV)</button>
      <button class="danger" id="o-reset">Clear today's board (${today_})</button>
    </div></div>`
  overlay.appendChild(el)
  ;(el.querySelector('#o-mode') as HTMLSelectElement).value = settings.mode
  ;(el.querySelector('#o-len') as HTMLSelectElement).value = settings.length
  el.addEventListener('pointerdown', e => e.stopPropagation())
  el.querySelector('#o-save')!.addEventListener('click', () => {
    settings.mode = (el.querySelector('#o-mode') as HTMLSelectElement).value as Settings['mode']
    settings.session = ((el.querySelector('#o-session') as HTMLInputElement).value || 'BOOTH').replace(/[^A-Za-z0-9-]/g, '').toUpperCase() || 'BOOTH'
    settings.length = (el.querySelector('#o-len') as HTMLSelectElement).value as Settings['length']
    settings.sound = (el.querySelector('#o-sound') as HTMLInputElement).checked
    settings.reducedMotion = (el.querySelector('#o-rm') as HTMLInputElement).checked
    settings.idleSec = Math.max(10, Math.min(300, Number((el.querySelector('#o-idle') as HTMLInputElement).value) || 30))
    saveSettings()
    sfx.enabled = settings.sound
    renderer.reducedMotion = settings.reducedMotion
    el.remove()
    showAttract()
  })
  el.querySelector('#o-full')!.addEventListener('click', () => { void document.documentElement.requestFullscreen?.() })
  el.querySelector('#o-csv')!.addEventListener('click', () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toCsv(board)], { type: 'text/csv' }))
    a.download = `once-board-${today()}.csv`
    a.click()
  })
  let armed = false
  const reset = el.querySelector('#o-reset') as HTMLButtonElement
  reset.addEventListener('click', () => {
    if (!armed) { armed = true; reset.textContent = 'Tap again to confirm'; return }
    const seed = currentSeed()
    board = board.filter(e => !(e.day === today() && e.seed === seed))
    store.set(board)
    reset.textContent = 'Cleared'
  })
}

// ---------- input ----------
let cornerTaps: number[] = []
canvas.addEventListener('pointerdown', onPointer)
overlay.addEventListener('pointerdown', onPointer)
function onPointer(e: PointerEvent) {
  lastInput = performance.now()
  if (e.clientX < 90 && e.clientY < 90) {
    cornerTaps = [...cornerTaps.filter(t => lastInput - t < 3000), lastInput]
    if (cornerTaps.length >= 5) { cornerTaps = []; showOperator(); return }
  }
  if (screen === 'attract' && e.target === canvas) return showHowto()
  if (screen === 'attract' && (e.target as HTMLElement).closest('.screen') && !(e.target as HTMLElement).closest('.panel')) return showHowto()
  if (screen === 'results' && savedAt && !(e.target as HTMLElement).closest('.panel')) return showAttract()
  if (screen === 'play' && game) {
    e.preventDefault()
    const f = renderer.toField(e.clientX, e.clientY)
    const ev = game.tap(f.x, f.y, performance.now() - startedAt)
    handleEvents([ev])
  }
}
addEventListener('keydown', e => {
  lastInput = performance.now()
  if (e.key === 'O' && e.shiftKey) return showOperator()
  if (document.querySelector('.op')) return
  if (e.key === 'Escape') return showAttract()
  if (screen === 'attract' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); return showHowto() }
  if (screen === 'howto' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); return startGame() }
  if (screen === 'results') {
    if (savedAt && (e.key === ' ' || e.key === 'Enter')) return showAttract()
    if (e.key === 'Backspace') return typeKey('DEL')
    if (e.key === 'Enter') return typeKey('OK')
    if (/^[a-z]$/i.test(e.key)) return typeKey(e.key.toUpperCase())
  }
})

function handleEvents(evs: GameEvent[]) {
  if (!game) return
  renderer.onEvents(game, evs, performance.now())
  for (const ev of evs) {
    if (ev.kind === 'hit') sfx.hit(ev.streak)
    else if (ev.kind === 'repeat') sfx.repeat()
    else if (ev.kind === 'round') sfx.go()
    else if (ev.kind === 'end') sfx.end()
  }
}

// ---------- demo (attract mode) ----------
function startDemo() {
  demoRun++
  const g = new Game(`demo-${demoRun}`, cfg())
  demo = { game: g, bot: new Bot(BOTS.demo, `demo-${demoRun}`), t0: performance.now() }
}

// ---------- main loop ----------
let lastCount = -1
let lastPhase = ''
function frame(now: number) {
  if (screen === 'play' && game) {
    const t = now - startedAt
    handleEvents(game.update(t))
    updateHud(game, t)
    renderer.draw(game, now)
    if (game.phase(t) === 'done') {
      const st = game.stats()
      setTimeout(() => showResults(st), 500)
      game = null
    }
  } else if (demo && screen === 'attract') {
    const t = now - demo.t0
    for (const tap of demo.bot.step(demo.game, t)) renderer.onEvents(demo.game, [demo.game.tap(tap.x, tap.y, t)], now)
    renderer.onEvents(demo.game, demo.game.update(t), now)
    renderer.draw(demo.game, now, { dim: 0.3 })
    if (demo.game.phase(t) === 'done') startDemo()
  } else {
    renderer.draw(null, now)
  }
  if ((screen === 'results' || screen === 'howto') && now - lastInput > settings.idleSec * 1000 && !document.querySelector('.op')) showAttract()
  requestAnimationFrame(frame)
}

function updateHud(g: Game, t: number) {
  const ph = g.phase(t)
  const r = g.round(t)
  $('hud-game').textContent = `GAME ${r + 1} / ${g.cfg.rounds.length}`
  $('hud-score').textContent = fmt(g.score)
  const mult = comboMult(g.streak)
  $('hud-mult').textContent = `×${mult.toFixed(2)}`
  $('hud-streak').textContent = `streak ${g.streak}`
  ;($('hud-time') as HTMLElement).style.transform = `scaleX(${ph === 'play' ? g.roundLeft(t) / g.cfg.roundMs : ph === 'intro' ? 1 : 0})`
  const card = document.getElementById('card')
  if (!card) return
  if (ph === 'intro') {
    const n = Math.ceil((g.cfg.introMs - t) / 1000)
    if (n !== lastCount) { lastCount = n; card.innerHTML = `<div><div class="count">${n}</div><div class="gap-sub">Hit each sigil once. Never twice.</div></div>`; sfx.tick() }
  } else if (ph === 'gap') {
    if (lastPhase !== `gap${r}`) {
      lastPhase = `gap${r}`
      const next = r + 2
      card.innerHTML = `<div><div class="gap-title">Game ${next}</div><div class="gap-sub">${g.burned.size} burned and still burned. ${g.cfg.rounds[r + 1]?.newSigils ?? 0} new sigils join.</div></div>`
    }
  } else if (lastPhase !== `play${r}`) {
    lastPhase = `play${r}`
    card.innerHTML = ''
  }
}

// expose read-only state for automated end-to-end checks and the demo recorder
Object.defineProperty(window, '__once', { get: () => ({ screen, game, rect: renderer.rect, startedAt }) })

showAttract()
requestAnimationFrame(frame)
