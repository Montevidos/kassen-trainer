// Раунды тренажёра сдачи: обычные покупатели и разные ситуации с деньгами.
import { bestChange, COINS, DRAWER_DENOMS, NOTES, optimalChange, rand, sum, type Rng } from './engine/money'

export type Level = 1 | 2 | 3
export type Kind =
  | 'normal' // купюра — сдача с мелочью
  | 'coinsIn' // покупатель сам докладывает монеты (20,02 € и т.п.)
  | 'late' // докладывает центы уже после того, как касса посчитала сдачу
  | 'shortDrawer' // в ящике кончилась мелочь — надо попросить центы
  | 'tooLittle' // дал меньше, чем нужно
  | 'claimsExact' // «passt genau», а одной монеты не хватает
  | 'wantsCoins' // сдачу только монетами
  | 'exchange' // разменять 50 €
  | 'bigNote' // крупная купюра на маленькую сумму
  | 'complaint' // после верной сдачи: «вы мне недодали!»

export interface Line { de: string; ru: string }

export interface Round {
  kind: Kind
  total: number
  given: number[] // что лежит на столе в начале
  later: number[] // монеты, которые покупатель доложит позже (late)
  rest: number[] // что доложит, если сказать «не хватает»
  empty: number[] // пустые ячейки ящика
  askOptions: number[] // варианты «сколько центов попросить»
  line: Line | null // что говорит покупатель
}

export const LEVELS: { n: Level; label: string; max: number }[] = [
  { n: 1, label: 'до 20 €', max: 2000 },
  { n: 2, label: 'до 60 €', max: 6000 },
  { n: 3, label: 'до 150 €', max: 15000 },
]

export const KIND_LABEL: Record<Kind, string> = {
  normal: 'Обычный покупатель',
  coinsIn: 'Докладывает монеты',
  late: 'Мелочь после ввода',
  shortDrawer: 'В кассе нет мелочи',
  tooLittle: 'Дал меньше',
  claimsExact: '«Passt genau»',
  wantsCoins: 'Сдача монетами',
  exchange: 'Размен 50 €',
  bigNote: 'Крупная купюра',
  complaint: 'Жалоба на сдачу',
}

const WEIGHTS: Record<Level, [Kind, number][]> = {
  1: [['normal', 55], ['coinsIn', 10], ['late', 7], ['tooLittle', 8], ['claimsExact', 5], ['wantsCoins', 5], ['exchange', 5], ['complaint', 5]],
  2: [['normal', 35], ['coinsIn', 10], ['late', 9], ['shortDrawer', 9], ['tooLittle', 8], ['claimsExact', 7], ['wantsCoins', 6], ['exchange', 4], ['bigNote', 7], ['complaint', 5]],
  3: [['normal', 22], ['coinsIn', 10], ['late', 11], ['shortDrawer', 12], ['tooLittle', 9], ['claimsExact', 9], ['wantsCoins', 6], ['exchange', 4], ['bigNote', 10], ['complaint', 7]],
}

function pickKind(rng: Rng, level: Level): Kind {
  const w = WEIGHTS[level]
  let r = rng() * w.reduce((a, [, x]) => a + x, 0)
  for (const [k, x] of w) {
    if ((r -= x) < 0) return k
  }
  return 'normal'
}

function randomTotal(rng: Rng, level: Level): number {
  const max = LEVELS[level - 1].max
  for (;;) {
    const euros = rand(rng, 0, Math.floor(max / 100) - 1)
    const cents = rng() < 0.3 ? [99, 49, 79, 29, 95][rand(rng, 0, 4)] : rand(rng, 1, 99)
    const total = euros * 100 + cents
    if (total >= 50) return total
  }
}

/** Купюры, которыми покупатель закрывает сумму: обычно ближайшая, иногда крупнее. */
export function notesFor(total: number, rng: Rng, level: Level): number[] {
  const notes = [500, 1000, 2000, 5000, 10000]
  const fit = notes.filter((n) => n > total)
  if (fit.length) {
    const bigger = level >= 2 && fit.length > 1 && rng() < 0.35
    return [bigger ? fit[1] : fit[0]]
  }
  const out: number[] = []
  let rest = total
  while (rest > 0) {
    const n = rest > 5000 ? (rng() < 0.5 ? 5000 : 10000) : notes.find((x) => x > rest) ?? 5000
    out.push(n)
    rest -= n
  }
  return out.sort((a, b) => b - a)
}

/**
 * Оплата «из кошелька»: разные купюры и монеты, как люди реально кладут на стол
 * (например, 20 + 10 + 2 € + 50 ct за 31,40). Покупатель кладёт крупное, пока не хватит,
 * и не кладёт лишнего.
 */
export function messyPay(total: number, rng: Rng, level: Level): number[] {
  const maxNote = level === 1 ? 2000 : 5000
  const wallet: number[] = []
  const add = (d: number, max: number) => {
    for (let i = rand(rng, 0, max); i > 0; i--) wallet.push(d)
  }
  ;[5000, 2000, 1000, 500].filter((d) => d <= maxNote).forEach((d) => add(d, d >= 2000 ? 2 : 2))
  ;[200, 100, 50, 20, 10, 5, 2, 1].forEach((d) => add(d, d >= 50 ? 3 : 2))
  wallet.sort((a, b) => b - a)
  if (sum(wallet) < total) return []
  const out: number[] = []
  if (rng() < 0.65) {
    // «поближе к сумме»: купюры, не превышая суммы, потом добирает монетами
    const notes = wallet.filter((d) => d >= 500)
    const coins = wallet.filter((d) => d < 500)
    for (const d of notes) if (sum(out) + d <= total) out.push(d)
    for (const d of coins) {
      if (sum(out) >= total) break
      out.push(d)
    }
    if (sum(out) < total) {
      // монет не хватило — добавляет купюру
      const left = notes.filter((d) => !out.includes(d) || notes.filter((x) => x === d).length > out.filter((x) => x === d).length)
      const n = [...left].reverse().find((d) => sum(out) + d >= total)
      if (!n) return []
      out.push(n)
    }
  } else {
    // кладёт по убыванию, пока не хватит
    for (const d of wallet) {
      if (sum(out) >= total) break
      out.push(d)
    }
  }
  // лишнее мелкое забирает обратно
  for (let i = out.length - 1; i >= 0; i--) {
    if (sum(out) - out[i] >= total) out.splice(i, 1)
  }
  return out
}

const base = (kind: Kind, total: number, given: number[]): Round => ({ kind, total, given, later: [], rest: [], empty: [], askOptions: [], line: null })

/** Какие мелкие монеты «кончились», чтобы эту сдачу нельзя было собрать. */
function emptyFor(change: number): number[] {
  const used = optimalChange(change).filter((d) => d <= 20)
  if (!used.length) return []
  const min = Math.min(...used)
  const e: number[] = []
  for (const d of [1, 2, 5, 10, 20]) {
    e.push(d)
    if (d >= min && !bestChange(change, DRAWER_DENOMS.filter((x) => !e.includes(x)))) return e
  }
  return []
}

export function makeRound(rng: Rng, level: Level, force?: Kind): Round {
  const kind = force ?? pickKind(rng, level)
  const wantMixed = rng() >= 0.45 // половина покупателей платит смесью купюр и монет
  for (let attempt = 0; attempt < 200; attempt++) {
    const total = randomTotal(rng, level)
    const notes = notesFor(total, rng, level)
    const cents = total % 100
    switch (kind) {
      case 'normal': {
        // примерно половина — одной купюрой, половина — смесью купюр и монет
        if (!wantMixed) return base(kind, total, notes)
        const mixed = messyPay(total, rng, level)
        if (mixed.length < 2 || sum(mixed) <= total) continue
        return base(kind, total, mixed)
      }
      case 'coinsIn': {
        // 7,52 → 10,02 (сдача без мелочи) или 7,52 → 12,52 (сдача пятёркой)
        if (cents === 0) continue
        const tail = rng() < 0.6 ? cents : total % 500
        if (tail < 1 || sum(notes) + tail - total <= 0) continue
        return { ...base(kind, total, [...notes, ...optimalChange(tail, COINS)]), line: { de: 'Ich gebe Ihnen noch ein bisschen Kleingeld dazu.', ru: 'Я дам вам ещё немного мелочи.' } }
      }
      case 'late': {
        if (cents === 0 || cents > 50) continue
        return { ...base(kind, total, notes), later: optimalChange(cents, COINS), line: { de: 'Warten Sie, ich hab noch ein paar Cent!', ru: 'Подождите, у меня есть ещё пара центов!' } }
      }
      case 'shortDrawer': {
        const ch = sum(notes) - total
        const empty = emptyFor(ch)
        if (!empty.length) continue
        const avail = DRAWER_DENOMS.filter((d) => !empty.includes(d))
        const valid: number[] = []
        const invalid: number[] = []
        for (let x = 1; x <= 30; x++) (bestChange(ch + x, avail) ? valid : invalid).push(x)
        if (!valid.length || invalid.length < 2) continue
        const opts = [valid[0], invalid[0], invalid[Math.min(invalid.length - 1, 1 + rand(rng, 0, 3))]]
        if (valid[1] && valid[1] < 25) opts.push(valid[1])
        return { ...base(kind, total, notes), empty, askOptions: [...new Set(opts)].sort((a, b) => a - b) }
      }
      case 'tooLittle': {
        const mixed = messyPay(total, rng, level)
        const partial = mixed.length > 2 && rng() < 0.5 ? mixed.slice(0, -1) // самую мелкую часть «забыл»
          : total >= 500 ? optimalChange(Math.floor(total / 500) * 500, NOTES) : optimalChange(Math.floor(total / 100) * 100, COINS)
        if (!partial.length || sum(partial) >= total) continue
        return { ...base(kind, total, partial), rest: notesFor(total - sum(partial), rng, 1), line: { de: 'So, bitte schön.', ru: 'Вот, пожалуйста.' } }
      }
      case 'claimsExact': {
        const exact = optimalChange(total, [...NOTES, ...COINS])
        const i = exact.findIndex((d) => d <= 50 && d > 1)
        if (i < 0) continue
        const pieces = [...exact]
        pieces[i] = COINS.find((d) => d < exact[i])!
        return { ...base(kind, total, pieces), rest: optimalChange(total - sum(pieces), COINS), line: { de: 'Das passt genau, oder?', ru: 'Тут ровно, да?' } }
      }
      case 'wantsCoins': {
        const ch = sum(notes) - total
        if (ch <= 0 || ch >= 1000) continue
        return { ...base(kind, total, notes), line: { de: 'Das Rückgeld bitte nur in Münzen, ich brauche Kleingeld.', ru: 'Сдачу, пожалуйста, только монетами — мне нужна мелочь.' } }
      }
      case 'exchange':
        return { ...base(kind, 0, [5000]), line: { de: 'Können Sie mir einen Fünfziger wechseln?', ru: 'Можете разменять пятьдесят евро?' } }
      case 'bigNote': {
        if (total > 3000) continue
        const big = total < 1500 ? (rng() < 0.5 ? 10000 : 5000) : rng() < 0.5 ? 20000 : 10000
        return { ...base(kind, total, [big]), line: { de: big >= 10000 ? 'Ich hab leider nur einen großen Schein.' : 'Ich hab nur einen Fünfziger.', ru: 'У меня, к сожалению, только крупная купюра.' } }
      }
      case 'complaint': {
        const mixed = rng() < 0.5 ? messyPay(total, rng, level) : notes
        if (sum(mixed) <= total) continue
        return base(kind, total, mixed)
      }
    }
  }
  return base('normal', 1349, [2000])
}

/** Сколько покупатель в итоге отдаёт (с учётом позже доложенных монет). */
export const finalGiven = (r: Round, extra: number[] = []) => sum(r.given) + sum(r.later) + sum(extra)
