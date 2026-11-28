// Озвучка немецкой речи через встроенный синтезатор браузера.

let voices: SpeechSynthesisVoice[] = []
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined

function loadVoices() {
  if (!synth) return
  voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de'))
}
if (synth) {
  loadVoices()
  synth.onvoiceschanged = loadVoices
}

export const ttsSupported = () => !!synth

const PREFERRED = ['Anna', 'Helena', 'Petra', 'Markus', 'Yannick', 'Google Deutsch', 'Katja', 'Conrad', 'Martin']

function pickVoice(index = 0): SpeechSynthesisVoice | undefined {
  if (!voices.length) loadVoices()
  if (!voices.length) return undefined
  const preferred = PREFERRED.map((n) => voices.find((v) => v.name.includes(n))).filter(Boolean) as SpeechSynthesisVoice[]
  const pool = preferred.length ? [...preferred, ...voices.filter((v) => !preferred.includes(v))] : voices
  return pool[index % pool.length]
}

export interface SpeakOpts {
  rate?: number
  pitch?: number
  voiceIndex?: number
}

export function speak(text: string, opts: SpeakOpts = {}): Promise<void> {
  return new Promise((resolve) => {
    if (!synth) return resolve()
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'
    const v = pickVoice(opts.voiceIndex ?? 0)
    if (v) u.voice = v
    u.rate = opts.rate ?? 0.95
    u.pitch = opts.pitch ?? 1
    let done = false
    const finish = () => {
      if (!done) {
        done = true
        resolve()
      }
    }
    u.onend = finish
    u.onerror = finish
    // страховка: некоторые браузеры не присылают onend
    setTimeout(finish, 1500 + text.length * 120)
    synth.speak(u)
  })
}

export function stopSpeaking() {
  synth?.cancel()
}
