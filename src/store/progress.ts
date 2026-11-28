import { load, save } from './storage'

export type MistakeKind =
  | 'change' // неправильная сдача
  | 'entry' // неверно введена полученная сумма
  | 'notOptimal' // сдача верная, но не самыми удобными купюрами
  | 'phrase' // фраза не получилась
  | 'amountSpoken' // сумма названа неверно
  | 'age' // ошибка при проверке возраста
  | 'plu' // неверный PLU-код
  | 'missedTuete' // забыла пробить пакет
  | 'storno' // сторно сделано неправильно
  | 'numbersHear' // не поняла сумму на слух
  | 'falsche' // не проверила крупную купюру
  | 'wish' // не выполнила просьбу покупателя (сдача монетами, размен)
  | 'complaint' // поверила ложной жалобе / не поверила верной

export const MISTAKE_RU: Record<MistakeKind, string> = {
  change: 'Неправильная сдача',
  entry: 'Неверно введена полученная сумма',
  notOptimal: 'Сдача не самыми удобными монетами',
  phrase: 'Фраза не распознана / неточная',
  amountSpoken: 'Сумма названа неверно',
  age: 'Ошибка при проверке возраста',
  plu: 'Неверный PLU-код',
  missedTuete: 'Забыла пробить пакет',
  storno: 'Проблема со сторно',
  numbersHear: 'Не поняла сумму на слух',
  falsche: 'Не проверила крупную купюру',
  wish: 'Не выполнила просьбу покупателя',
  complaint: 'Ошибка при жалобе на сдачу',
}

export interface ShiftRecord {
  date: string
  level: number
  customers: number
  seconds: number
  score: number
  mistakes: number
  cashDiff: number // итоговая разница в кассе, центы (+ излишек, − недостача)
}

export interface Progress {
  shifts: ShiftRecord[]
  mistakes: Partial<Record<MistakeKind, number>>
  phrases: Record<string, { tries: number; ok: number }>
  drills: Record<string, { rounds: number; correct: number; total: number; bestMs?: number }>
}

const KEY = 'kt.progress.v1'
const EMPTY: Progress = { shifts: [], mistakes: {}, phrases: {}, drills: {} }

export const getProgress = (): Progress => load(KEY, EMPTY)

function update(fn: (p: Progress) => void) {
  const p = getProgress()
  fn(p)
  save(KEY, p)
}

export const addMistake = (k: MistakeKind) => update((p) => (p.mistakes[k] = (p.mistakes[k] ?? 0) + 1))
export const addPhraseTry = (id: string, ok: boolean) =>
  update((p) => {
    const r = (p.phrases[id] ??= { tries: 0, ok: 0 })
    r.tries++
    if (ok) r.ok++
  })
export const addShift = (s: ShiftRecord) => update((p) => p.shifts.unshift(s))
export const addDrill = (id: string, correct: number, total: number, ms: number) =>
  update((p) => {
    const d = (p.drills[id] ??= { rounds: 0, correct: 0, total: 0 })
    d.rounds++
    d.correct += correct
    d.total += total
    if (correct === total && (!d.bestMs || ms < d.bestMs)) d.bestMs = ms
  })
export const resetProgress = () => save(KEY, EMPTY)
