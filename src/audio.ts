/** All sound is synthesized in the browser (WebAudio). No samples, no third-party music. */
export class Sfx {
  private ac: AudioContext | null = null
  enabled = true

  unlock() {
    if (!this.ac) {
      try { this.ac = new AudioContext() } catch { this.ac = null }
    }
    void this.ac?.resume()
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, slide = 0, delay = 0) {
    if (!this.enabled || !this.ac) return
    const ac = this.ac, t = ac.currentTime + delay
    const o = ac.createOscillator(), g = ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(ac.destination)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  hit(streak: number) {
    const base = 520 * Math.pow(2, Math.min(streak, 16) / 24)
    this.tone(base, 0.09, 'triangle', 0.14)
    this.tone(base * 1.5, 0.12, 'sine', 0.06, 0, 0.03)
  }
  repeat() { this.tone(180, 0.28, 'sawtooth', 0.09, -90) }
  tick() { this.tone(880, 0.05, 'sine', 0.06) }
  go() { this.tone(660, 0.12, 'triangle', 0.12); this.tone(990, 0.18, 'triangle', 0.1, 0, 0.08) }
  end() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1, 0, i * 0.09)) }
}
