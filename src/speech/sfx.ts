// Звуки кассы через WebAudio (без файлов).
let ctx: AudioContext | null = null
function ac() {
  if (!ctx) {
    const C = window.AudioContext || (window as any).webkitAudioContext
    if (!C) return null
    ctx = new C()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone(freq: number, ms: number, type: OscillatorType = 'square', gain = 0.05, delay = 0) {
  const c = ac()
  if (!c) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.value = gain
  o.connect(g).connect(c.destination)
  const t = c.currentTime + delay / 1000
  o.start(t)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000)
  o.stop(t + ms / 1000 + 0.02)
}

export const sfx = {
  beep: () => tone(2600, 90, 'square', 0.04),
  error: () => {
    tone(220, 160, 'sawtooth', 0.05)
    tone(180, 220, 'sawtooth', 0.05, 160)
  },
  ok: () => {
    tone(880, 90, 'sine', 0.08)
    tone(1320, 140, 'sine', 0.08, 90)
  },
  coin: () => tone(3200 + Math.random() * 600, 60, 'triangle', 0.05),
  drawer: () => {
    tone(140, 120, 'square', 0.04)
    tone(90, 160, 'square', 0.04, 80)
  },
  key: () => tone(1200, 30, 'square', 0.02),
}
