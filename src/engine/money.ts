// Все суммы — в центах (целые числа), чтобы не было ошибок округления.

export const NOTES = [50000, 20000, 10000, 5000, 2000, 1000, 500] as const
export const COINS = [200, 100, 50, 20, 10, 5, 2, 1] as const
export const DENOMS = [...NOTES, ...COINS] as const
/** Номиналы, которые лежат в кассовом ящике (крупные купюры кассир не выдаёт). */
export const DRAWER_DENOMS = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const

export type Pieces = number[] // список номиналов в центах, например [2000, 200, 50]

export const isNote = (d: number) => d >= 500

export function formatEuro(cents: number, withSign = true): string {
  const neg = cents < 0
  const abs = Math.abs(Math.round(cents))
  const euros = Math.floor(abs / 100)
  const c = abs % 100
  const s = `${neg ? '−' : ''}${euros.toLocaleString('de-DE')},${c.toString().padStart(2, '0')}`
  return withSign ? `${s} €` : s
}

export function denomLabel(d: number): string {
  return d >= 100 ? `${d / 100} €` : `${d} ct`
}

export const sum = (pieces: Pieces) => pieces.reduce((a, b) => a + b, 0)

/** Оптимальная сдача (минимум купюр и монет). Для евро жадный алгоритм оптимален. */
export function optimalChange(cents: number, denoms: readonly number[] = DRAWER_DENOMS): Pieces {
  const out: Pieces = []
  let rest = cents
  for (const d of denoms) {
    while (rest >= d) {
      out.push(d)
      rest -= d
    }
  }
  if (rest !== 0) throw new Error(`Cannot make change for ${cents}`)
  return out
}

export function countPieces(pieces: Pieces): Map<number, number> {
  const m = new Map<number, number>()
  for (const p of [...pieces].sort((a, b) => b - a)) m.set(p, (m.get(p) ?? 0) + 1)
  return m
}

/** Человекочитаемый список: «1 × 20 €, 2 × 50 ct». */
export function describePieces(pieces: Pieces): string {
  return [...countPieces(pieces)].map(([d, n]) => `${n} × ${denomLabel(d)}`).join(', ')
}

export type Rng = () => number
export const rand = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min
export const pick = <T,>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]
export const chance = (rng: Rng, p: number) => rng() < p

export type PaymentStyle =
  | 'exact' // без сдачи, «hab’s passend»
  | 'nextNote' // ближайшая купюра сверху
  | 'roundCoins' // купюра + центы, чтобы сдача была круглой (7,52 → 10,02)
  | 'noteAndCoins' // купюра + хвост, чтобы сдача была купюрой (7,52 → 12,52)
  | 'bigNote' // крупная купюра на маленькую сумму

export interface CashPayment {
  style: PaymentStyle
  pieces: Pieces
  /** Монеты, которые покупатель докладывает уже после того, как отдал купюры. */
  lateCoins: Pieces
}

/** Наименьшая купюра (или комбинация из двух), которой хватает на сумму. */
function coverWithNotes(total: number, rng: Rng): Pieces {
  const notes = [500, 1000, 2000, 5000, 10000]
  const single = notes.find((n) => n >= total)
  if (single && (single <= 5000 || chance(rng, 0.5))) return [single]
  // больше 50 € — несколькими купюрами
  const out: Pieces = []
  let rest = total
  while (rest > 0) {
    const n = rest > 5000 ? (chance(rng, 0.3) && rest > 10000 ? 10000 : 5000) : notes.find((x) => x >= rest)!
    out.push(n)
    rest -= n
  }
  return out
}

/** Монеты, которыми можно ровно заплатить «хвост» центов (если человек «нашёл мелочь»). */
function coinsFor(cents: number): Pieces {
  return optimalChange(cents, COINS)
}

export function generateCashPayment(total: number, rng: Rng, level: 1 | 2 | 3): CashPayment {
  const styles: [PaymentStyle, number][] =
    level === 1
      ? [['nextNote', 0.8], ['exact', 0.2]]
      : level === 2
        ? [['nextNote', 0.45], ['roundCoins', 0.25], ['noteAndCoins', 0.15], ['exact', 0.15]]
        : [['nextNote', 0.3], ['roundCoins', 0.25], ['noteAndCoins', 0.15], ['bigNote', 0.15], ['exact', 0.15]]
  let r = rng()
  let style: PaymentStyle = 'nextNote'
  for (const [s, p] of styles) {
    if (r < p) {
      style = s
      break
    }
    r -= p
  }

  const cents = total % 100
  const notes = coverWithNotes(total, rng)
  const notesSum = sum(notes)

  switch (style) {
    case 'exact': {
      // крупные части купюрами, остаток — монетами
      const euroPart = Math.floor(total / 500) * 500
      const pieces = [...(euroPart > 0 ? optimalChange(euroPart, NOTES) : []), ...coinsFor(total - euroPart)]
      return { style, pieces, lateCoins: [] }
    }
    case 'roundCoins': {
      if (cents === 0 || notesSum - total < 100) break
      // докладывает центы, чтобы сдача была без мелочи
      const coins = coinsFor(cents)
      const late = level === 3 && chance(rng, 0.5)
      return late ? { style, pieces: notes, lateCoins: coins } : { style, pieces: [...notes, ...coins], lateCoins: [] }
    }
    case 'noteAndCoins': {
      // 7,52 → 10 € + 2,52 € = 12,52 → сдача ровно 5 € (классика: «damit ich einen Fünfer bekomme»)
      const tail = total % 500
      if (total < 500 || tail < 100) break
      return { style, pieces: [...notes, ...coinsFor(tail)], lateCoins: [] }
    }
    case 'bigNote': {
      const big = total < 2000 ? pick(rng, [5000, 10000]) : total < 5000 ? pick(rng, [10000, 20000]) : 20000
      if (big <= total) break
      return { style, pieces: [big], lateCoins: [] }
    }
  }
  return { style: 'nextNote', pieces: notes, lateCoins: [] }
}

/** Детерминированный генератор случайных чисел (для тестов и повторяемости). */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Минимальный набор монет/купюр из доступных номиналов (DP). null — собрать нельзя. */
export function bestChange(cents: number, denoms: readonly number[]): Pieces | null {
  if (cents === 0) return []
  const best: (number | null)[] = new Array(cents + 1).fill(null)
  const from: number[] = new Array(cents + 1).fill(0)
  best[0] = 0
  for (let a = 1; a <= cents; a++) {
    for (const d of denoms) {
      if (d <= a && best[a - d] !== null && (best[a] === null || best[a - d]! + 1 < best[a]!)) {
        best[a] = best[a - d]! + 1
        from[a] = d
      }
    }
  }
  if (best[cents] === null) return null
  const out: Pieces = []
  for (let a = cents; a > 0; a -= from[a]) out.push(from[a])
  return out.sort((x, y) => y - x)
}

/** Сколько центов (1–99) попросить у покупателя, чтобы сдачу можно было собрать. */
export function smallestAsk(change: number, denoms: readonly number[]): number | null {
  for (let x = 1; x <= 99; x++) if (bestChange(change + x, denoms)) return x
  return null
}
