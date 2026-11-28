// Проигрывание заранее озвученных клипов (public/audio/*.mp3). Если клипа нет — голос браузера.
import { speak, stopSpeaking } from './tts'
import { getSettings } from '../store/storage'

const BASE = `${import.meta.env.BASE_URL}audio/`
let manifest: Record<string, { sec: number }> | null = null
let loading: Promise<void> | null = null
const audio = typeof Audio !== 'undefined' ? new Audio() : null
const speakingListeners = new Set<(on: boolean) => void>()
let speaking = false

function setSpeaking(on: boolean) {
  speaking = on
  speakingListeners.forEach((l) => l(on))
}
export const onSpeaking = (l: (on: boolean) => void) => {
  speakingListeners.add(l)
  return () => {
    speakingListeners.delete(l)
  }
}
export const isSpeaking = () => speaking

export function loadVoiceManifest(): Promise<void> {
  if (!loading) {
    loading = fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((m) => void (manifest = m))
      .catch(() => void (manifest = {}))
  }
  return loading
}

export const hasClip = (id: string) => !!manifest?.[id]

/** iOS: разблокировать звук первым касанием (вызывать в обработчике нажатия). */
export function unlockAudio() {
  if (!audio) return
  audio.muted = true
  audio.src = `${BASE}c-F1-hallo.mp3`
  audio.play().then(() => audio.pause()).catch(() => {}).finally(() => { audio.muted = false })
  void loadVoiceManifest()
}

export function stopVoice() {
  if (audio) {
    audio.pause()
    audio.currentTime = 0
  }
  stopSpeaking()
  setSpeaking(false)
}

/** Сыграть клип; если его нет — синтез браузера с запасным текстом. */
export async function playClip(id: string, fallbackText: string, opts: { pitch?: number; voiceIndex?: number } = {}): Promise<void> {
  if (!getSettings().sound) return
  await loadVoiceManifest()
  stopVoice()
  setSpeaking(true)
  try {
    if (audio && manifest?.[id]) {
      audio.src = `${BASE}${id}.mp3`
      audio.playbackRate = Math.min(1.25, Math.max(0.75, getSettings().rate / 0.9))
      await new Promise<void>((resolve) => {
        const done = () => {
          audio.onended = audio.onerror = null
          resolve()
        }
        audio.onended = done
        audio.onerror = done
        audio.play().catch(done)
      })
    } else {
      await speak(fallbackText, { rate: getSettings().rate, pitch: opts.pitch, voiceIndex: opts.voiceIndex })
    }
  } finally {
    setSpeaking(false)
  }
}
