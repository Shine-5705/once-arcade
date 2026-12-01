import { SIGILS, type Sigil } from './core/sigils.ts'
import type { Game, GameEvent } from './core/game.ts'
import { PLAYFIELD_ASPECT } from './core/schedule.ts'

export interface Rect { x: number; y: number; w: number; h: number }

/** Largest 16:9 playfield inside the viewport (CSS pixels). */
export function playfield(w: number, h: number): Rect {
  let pw = w, ph = w / PLAYFIELD_ASPECT
  if (ph > h) { ph = h; pw = h * PLAYFIELD_ASPECT }
  return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph }
}

const OUTLINE = '#e8edf6'
const FILL = 'rgba(12, 18, 34, 0.94)'

function shapePath(ctx: CanvasRenderingContext2D, shape: Sigil['shape'], cx: number, cy: number, r: number) {
  ctx.beginPath()
  const poly = (n: number, rot: number, rr = r) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i * 2 * Math.PI) / n
      const px = cx + rr * Math.cos(a), py = cy + rr * Math.sin(a)
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py)
    }
    ctx.closePath()
  }
  switch (shape) {
    case 'circle': ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); break
    case 'triangle': poly(3, -Math.PI / 2, r * 1.08); break
    case 'square': ctx.roundRect(cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6, r * 0.18); break
    case 'diamond': poly(4, -Math.PI / 2, r * 1.02); break
    case 'hexagon': poly(6, 0, r * 0.96); break
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 ? r * 0.5 : r * 1.06
        const px = cx + rr * Math.cos(a), py = cy + rr * Math.sin(a)
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py)
      }
      ctx.closePath()
      break
    }
  }
}

function markPath(ctx: CanvasRenderingContext2D, s: Sigil, cx: number, cy: number, r: number) {
  const m = s.shape === 'triangle' ? r * 0.82 : r
  const y = s.shape === 'triangle' ? cy + r * 0.16 : cy
  ctx.fillStyle = s.color
  ctx.strokeStyle = s.color
  ctx.lineCap = 'round'
  switch (s.mark) {
    case 'dot': ctx.beginPath(); ctx.arc(cx, y, m * 0.24, 0, Math.PI * 2); ctx.fill(); break
    case 'bar': ctx.beginPath(); ctx.roundRect(cx - m * 0.38, y - m * 0.1, m * 0.76, m * 0.2, m * 0.1); ctx.fill(); break
    case 'cross':
      ctx.lineWidth = m * 0.17
      ctx.beginPath(); ctx.moveTo(cx - m * 0.3, y); ctx.lineTo(cx + m * 0.3, y); ctx.moveTo(cx, y - m * 0.3); ctx.lineTo(cx, y + m * 0.3); ctx.stroke()
      break
    case 'ring': ctx.lineWidth = m * 0.12; ctx.beginPath(); ctx.arc(cx, y, m * 0.26, 0, Math.PI * 2); ctx.stroke(); break
  }
}

export function drawSigil(ctx: CanvasRenderingContext2D, s: Sigil, cx: number, cy: number, r: number, alpha = 1, outline = OUTLINE) {
  ctx.save()
  ctx.globalAlpha = alpha
  shapePath(ctx, s.shape, cx, cy, r)
  ctx.fillStyle = FILL
  ctx.fill()
  ctx.lineWidth = Math.max(2, r * 0.11)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = outline
  ctx.stroke()
  markPath(ctx, s, cx, cy, r)
  ctx.restore()
}

/** Small PNG of a sigil for DOM use (rules cards). */
export function sigilDataUrl(id: number, size = 144, outline = OUTLINE): string {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  drawSigil(ctx, SIGILS[id], size / 2, size / 2, size * 0.36, 1, outline)
  return c.toDataURL()
}

interface Fx { kind: 'burst' | 'text' | 'fly' | 'cross' | 'ripple'; t0: number; dur: number; x: number; y: number; color: string; text?: string; sigil?: number; tx?: number; ty?: number; size?: number }

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D
  private fx: Fx[] = []
  private shakeUntil = 0
  private readonly trayPulse = new Map<number, number>()
  reducedMotion = false
  dpr = 1
  cssW = 0
  cssH = 0
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 }
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.resize()
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.cssW = window.innerWidth
    this.cssH = window.innerHeight
    this.canvas.width = Math.round(this.cssW * this.dpr)
    this.canvas.height = Math.round(this.cssH * this.dpr)
    this.rect = playfield(this.cssW, this.cssH)
  }

  /** CSS-pixel point -> normalized playfield coords */
  toField(px: number, py: number): { x: number; y: number } {
    return { x: (px - this.rect.x) / this.rect.w, y: (py - this.rect.y) / this.rect.h }
  }

  private fp(x: number, y: number) { return { x: this.rect.x + x * this.rect.w, y: this.rect.y + y * this.rect.h } }

  /** slot center of a sigil in the burn tray */
  traySlot(g: Game, sigil: number): { x: number; y: number } {
    const round = g.schedule.introduced.findIndex(ids => ids.includes(sigil))
    const i = g.schedule.introduced[round].indexOf(sigil)
    return this.trayPos(round, i, g.schedule.introduced.length, g.schedule.introduced[round].length)
  }

  private trayPos(round: number, i: number, rounds: number, per: number) {
    const slot = 0.03, groupGap = 0.05
    const groupW = per * slot
    const total = rounds * groupW + (rounds - 1) * groupGap
    const x0 = 0.5 - total / 2 + round * (groupW + groupGap)
    return { x: x0 + slot * (i + 0.5), y: 0.915 }
  }

  onEvents(g: Game, evs: GameEvent[], now: number) {
    for (const e of evs) {
      if (e.kind === 'hit') {
        const s = SIGILS[e.spawn.sigil]
        const tgt = this.traySlot(g, e.spawn.sigil)
        this.fx.push({ kind: 'burst', t0: now, dur: 420, x: e.spawn.x, y: e.spawn.y, color: s.color })
        this.fx.push({ kind: 'text', t0: now, dur: 700, x: e.spawn.x, y: e.spawn.y - 0.075, color: '#e8edf6', text: `+${e.points}` })
        this.fx.push({ kind: 'fly', t0: now, dur: 380, x: e.spawn.x, y: e.spawn.y, tx: tgt.x, ty: tgt.y, color: s.color, sigil: s.id })
      } else if (e.kind === 'repeat') {
        this.fx.push({ kind: 'cross', t0: now, dur: 520, x: e.spawn.x, y: e.spawn.y, color: '#fb7185', sigil: e.spawn.sigil })
        this.fx.push({ kind: 'text', t0: now, dur: 900, x: e.spawn.x, y: e.spawn.y - 0.08, color: '#fb7185', text: `REPEAT ${e.points}` })
        this.trayPulse.set(e.spawn.sigil, now)
        if (!this.reducedMotion) this.shakeUntil = now + 220
      } else if (e.kind === 'whiff') {
        this.fx.push({ kind: 'ripple', t0: now, dur: 300, x: e.x, y: e.y, color: 'rgba(148,163,184,0.5)' })
      } else if (e.kind === 'expired' && e.wasFresh) {
        this.fx.push({ kind: 'ripple', t0: now, dur: 380, x: e.spawn.x, y: e.spawn.y, color: 'rgba(148,163,184,0.35)' })
      }
    }
  }

  draw(g: Game | null, now: number, opts: { dim?: number; showTray?: boolean } = {}) {
    const ctx = this.ctx
    const { rect } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.background()
    if (!g) return
    ctx.save()
    if (now < this.shakeUntil) {
      const k = (this.shakeUntil - now) / 220
      ctx.translate((Math.random() - 0.5) * 10 * k, (Math.random() - 0.5) * 6 * k)
    }
    const R = g.cfg.radius * rect.h
    const t = g.time
    for (const s of g.alive(t)) {
      const age = t - s.at, life = s.lifetimeMs
      const p = this.fp(s.x, s.y)
      const pop = this.reducedMotion ? 1 : Math.min(1, 0.55 + age / 180)
      const fade = age > life * 0.8 ? 1 - (age - life * 0.8) / (life * 0.2) * 0.6 : 1
      const glow = ctx.createRadialGradient(p.x, p.y, R * 0.2, p.x, p.y, R * 2)
      glow.addColorStop(0, SIGILS[s.sigil].color + '2e')
      glow.addColorStop(1, SIGILS[s.sigil].color + '00')
      ctx.fillStyle = glow
      ctx.fillRect(p.x - R * 2, p.y - R * 2, R * 4, R * 4)
      drawSigil(ctx, SIGILS[s.sigil], p.x, p.y, R * pop, fade)
      // timer ring
      ctx.save()
      ctx.globalAlpha = 0.55 * fade
      ctx.strokeStyle = '#94a3b8'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(p.x, p.y, R * 1.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - age / life))
      ctx.stroke()
      ctx.restore()
    }
    if (opts.showTray !== false) this.tray(g, now)
    this.effects(now, R)
    ctx.restore()
    if (opts.dim != null) {
      ctx.fillStyle = `rgba(7, 11, 22, ${1 - opts.dim})`
      ctx.fillRect(0, 0, this.cssW, this.cssH)
    }
  }

  private background() {
    const ctx = this.ctx
    const { cssW: w, cssH: h } = this
    ctx.fillStyle = '#070b16'
    ctx.fillRect(0, 0, w, h)
    const g = ctx.createRadialGradient(w * 0.5, h * 0.05, 0, w * 0.5, h * 0.05, Math.max(w, h) * 0.9)
    g.addColorStop(0, 'rgba(56, 189, 248, 0.10)')
    g.addColorStop(0.45, 'rgba(56, 189, 248, 0.02)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // faint dot grid
    ctx.fillStyle = 'rgba(148, 163, 184, 0.07)'
    const step = Math.max(28, Math.round(h / 26))
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) ctx.fillRect(x, y, 1.5, 1.5)
  }

  private tray(g: Game, now: number) {
    const ctx = this.ctx
    const intro = g.schedule.introduced
    const rs = this.rect.h * 0.019
    const current = g.round()
    intro.forEach((ids, r) => {
      const first = this.fp(this.trayPos(r, 0, intro.length, ids.length).x, 0.865)
      ctx.fillStyle = r <= current && g.phase() !== 'intro' ? 'rgba(232,237,246,0.6)' : 'rgba(148,163,184,0.3)'
      ctx.font = `600 ${Math.max(10, this.rect.h * 0.013)}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.fillText(`GAME ${r + 1}`, first.x - rs, first.y)
      ids.forEach((id, i) => {
        const pos = this.trayPos(r, i, intro.length, ids.length)
        const p = this.fp(pos.x, pos.y)
        const pulse = this.trayPulse.get(id)
        if (g.isBurned(id)) {
          const hot = pulse != null && now - pulse < 700
          drawSigil(ctx, SIGILS[id], p.x, p.y, rs * (hot ? 1.35 : 1), 1, hot ? '#fb7185' : OUTLINE)
        } else {
          ctx.strokeStyle = 'rgba(148,163,184,0.25)'
          ctx.lineWidth = 1.5
          ctx.beginPath(); ctx.arc(p.x, p.y, rs * 0.75, 0, Math.PI * 2); ctx.stroke()
        }
      })
    })
  }

  private effects(now: number, R: number) {
    const ctx = this.ctx
    this.fx = this.fx.filter(f => now - f.t0 < f.dur)
    for (const f of this.fx) {
      const k = (now - f.t0) / f.dur
      const p = this.fp(f.x, f.y)
      ctx.save()
      switch (f.kind) {
        case 'burst':
          ctx.globalAlpha = 1 - k
          ctx.strokeStyle = f.color
          ctx.lineWidth = 3
          ctx.beginPath(); ctx.arc(p.x, p.y, R * (1 + k * 1.2), 0, Math.PI * 2); ctx.stroke()
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2
            const d = R * (1.2 + k * 1.6)
            ctx.fillStyle = f.color
            ctx.fillRect(p.x + Math.cos(a) * d - 2, p.y + Math.sin(a) * d - 2, 4, 4)
          }
          break
        case 'text':
          ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
          ctx.fillStyle = f.color
          ctx.font = `700 ${Math.round(R * 0.62)}px Inter, system-ui, sans-serif`
          ctx.textAlign = 'center'
          ctx.fillText(f.text!, p.x, p.y - (this.reducedMotion ? 0 : k * R * 0.6))
          break
        case 'fly': {
          const e = 1 - Math.pow(1 - k, 3)
          const q = this.fp(f.x + (f.tx! - f.x) * e, f.y + (f.ty! - f.y) * e)
          drawSigil(ctx, SIGILS[f.sigil!], q.x, q.y, R * (1 - e * 0.75), 1 - k * 0.3)
          break
        }
        case 'cross':
          drawSigil(ctx, SIGILS[f.sigil!], p.x, p.y, R, 1 - k, '#fb7185')
          ctx.globalAlpha = 1 - k
          ctx.strokeStyle = '#fb7185'
          ctx.lineWidth = 5
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(p.x - R * 0.9, p.y - R * 0.9); ctx.lineTo(p.x + R * 0.9, p.y + R * 0.9)
          ctx.moveTo(p.x + R * 0.9, p.y - R * 0.9); ctx.lineTo(p.x - R * 0.9, p.y + R * 0.9)
          ctx.stroke()
          break
        case 'ripple':
          ctx.globalAlpha = 1 - k
          ctx.strokeStyle = f.color
          ctx.lineWidth = 2
          ctx.beginPath(); ctx.arc(p.x, p.y, R * (0.3 + k * 0.8), 0, Math.PI * 2); ctx.stroke()
          break
      }
      ctx.restore()
    }
  }
}
