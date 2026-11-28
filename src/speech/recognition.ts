// Распознавание немецкой речи (Web Speech API). Chrome/Android, Safari/iOS 14.5+.

type SR = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: any) => void) | null
  onerror: ((e: any) => void) | null
  onend: (() => void) | null
}

function getCtor(): (new () => SR) | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as any
  return w.SpeechRecognition || w.webkitSpeechRecognition
}

export const recognitionSupported = () => !!getCtor()

export interface ListenResult {
  alternatives: string[]
  error?: 'no-speech' | 'not-allowed' | 'network' | 'aborted' | 'other'
}

let current: SR | null = null

export function stopListening() {
  try {
    current?.stop()
  } catch {
    /* ignore */
  }
}

/** Слушает одну фразу. onInterim — промежуточный текст для показа «вживую». */
export function listenOnce(onInterim?: (text: string) => void, timeoutMs = 8000): Promise<ListenResult> {
  return new Promise((resolve) => {
    const Ctor = getCtor()
    if (!Ctor) return resolve({ alternatives: [], error: 'other' })
    window.speechSynthesis?.cancel()
    const rec = new Ctor()
    current = rec
    rec.lang = 'de-DE'
    rec.interimResults = true
    rec.maxAlternatives = 5
    rec.continuous = false
    let finalAlts: string[] = []
    let lastInterim = ''
    let error: ListenResult['error']
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      current = null
      const alts = finalAlts.length ? finalAlts : lastInterim ? [lastInterim] : []
      resolve({ alternatives: alts, error: alts.length ? undefined : (error ?? 'no-speech') })
    }
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) {
          finalAlts = Array.from(r as ArrayLike<{ transcript: string }>).map((a) => a.transcript.trim())
        } else {
          lastInterim = r[0].transcript
          onInterim?.(lastInterim)
        }
      }
      if (finalAlts.length) onInterim?.(finalAlts[0])
    }
    rec.onerror = (e: any) => {
      const code = e?.error
      error = code === 'no-speech' ? 'no-speech' : code === 'not-allowed' || code === 'service-not-allowed' ? 'not-allowed' : code === 'network' ? 'network' : code === 'aborted' ? 'aborted' : 'other'
    }
    rec.onend = finish
    const timer = setTimeout(() => {
      try {
        rec.stop()
      } catch {
        finish()
      }
      setTimeout(finish, 800)
    }, timeoutMs)
    try {
      rec.start()
    } catch {
      error = 'other'
      finish()
    }
  })
}
