// Локальное хранение (всё в try/catch: в приватном режиме localStorage может быть недоступен).
import { useEffect, useState } from 'react'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

export function save<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

export interface Settings {
  level: 1 | 2 | 3
  mic: boolean
  rate: number // скорость речи покупателей
  changeMode: 'realistic' | 'mental'
  showRu: boolean // сразу показывать перевод реплик покупателя
  sound: boolean
  recognizer: 'auto' | 'browser' | 'whisper' // auto: встроенное распознавание, при сбое — Whisper на устройстве
}

export const DEFAULT_SETTINGS: Settings = { level: 1, mic: true, rate: 0.9, changeMode: 'realistic', showRu: true, sound: true, recognizer: 'auto' }

const SKEY = 'kt.settings.v1'
let settings = load(SKEY, DEFAULT_SETTINGS)
const listeners = new Set<() => void>()

export const getSettings = () => settings
export function setSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch }
  save(SKEY, settings)
  listeners.forEach((l) => l())
}
export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((x) => x + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return [settings, setSettings]
}
