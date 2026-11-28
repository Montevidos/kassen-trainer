// Немецкие числительные: число → слова и распознанная речь → число.

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun',
  'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn']
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig']

/** 0–999 999 словами, как пишется по-немецки: 47 → «siebenundvierzig». */
export function intToGerman(n: number): string {
  if (n < 0 || !Number.isInteger(n)) throw new Error('bad number')
  if (n < 20) return ONES[n]
  if (n < 100) {
    const o = n % 10
    const t = TENS[Math.floor(n / 10)]
    return o === 0 ? t : `${o === 1 ? 'ein' : ONES[o]}und${t}`
  }
  if (n < 1000) {
    const h = Math.floor(n / 100)
    const r = n % 100
    return `${h === 1 ? 'ein' : ONES[h]}hundert${r ? intToGerman(r) : ''}`
  }
  const th = Math.floor(n / 1000)
  const r = n % 1000
  return `${th === 1 ? 'ein' : intToGerman(th)}tausend${r ? intToGerman(r) : ''}`
}

/** Сумма так, как её говорят на кассе: 2347 → «dreiundzwanzig Euro siebenundvierzig». */
export function euroToGerman(cents: number, accusative = false): string {
  const e = Math.floor(cents / 100)
  const c = cents % 100
  if (cents === 1) return accusative ? 'einen Cent' : 'ein Cent'
  if (cents === 100) return accusative ? 'einen Euro' : 'ein Euro'
  // «hundertzwanzig Euro» — так говорят чаще, чем «einhundertzwanzig»
  const ew = e === 1 ? 'ein' : e >= 100 && e < 200 ? intToGerman(e).replace(/^ein/, '') : intToGerman(e)
  if (e === 0) return `${intToGerman(c)} Cent`
  if (c === 0) return `${ew} Euro`
  return `${ew} Euro ${intToGerman(c)}`
}

/** Нормализация для сравнения: нижний регистр, без умлаутов и ß. */
export function normalizeDe(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[’'`´]/g, '')
}

const BASE: Record<string, number> = {}
ONES.forEach((w, i) => (BASE[normalizeDe(w)] = i))
TENS.forEach((w, i) => w && (BASE[normalizeDe(w)] = i * 10))
Object.assign(BASE, { ein: 1, eine: 1, einen: 1, einem: 1, zwo: 2, null: 0 })

/** Разбор одного немецкого числового слова (без пробелов): «dreihundertsiebenundvierzig» → 347. */
export function parseGermanWord(word: string): number | null {
  const w = normalizeDe(word)
  if (!w) return null
  if (w in BASE) return BASE[w]
  const ti = w.indexOf('tausend')
  if (ti >= 0) {
    const left = w.slice(0, ti)
    const right = w.slice(ti + 7)
    const l = left ? parseGermanWord(left) : 1
    const r = right ? parseGermanWord(right) : 0
    return l === null || r === null ? null : l * 1000 + r
  }
  const hi = w.indexOf('hundert')
  if (hi >= 0) {
    const left = w.slice(0, hi)
    const right = w.slice(hi + 7)
    const l = left ? parseGermanWord(left) : 1
    const r = right ? parseGermanWord(right) : 0
    return l === null || r === null || l > 9 ? null : l * 100 + r
  }
  const ui = w.indexOf('und')
  if (ui > 0) {
    const o = BASE[w.slice(0, ui)]
    const t = BASE[w.slice(ui + 3)]
    if (o !== undefined && o >= 1 && o <= 9 && t !== undefined && t >= 20 && t % 10 === 0) return o + t
  }
  return null
}

const CONNECTORS = new Set(['und', 'hundert', 'tausend'])
const EURO_WORDS = new Set(['euro', 'eur', '€', 'euros'])
const CENT_WORDS = new Set(['cent', 'ct', 'cents'])

type Tok = { kind: 'num'; value: number; decimal?: number } | { kind: 'euro' } | { kind: 'cent' } | { kind: 'komma' } | { kind: 'other' }

function tokenize(text: string): Tok[] {
  const raw = normalizeDe(text)
    .replace(/€/g, ' € ')
    .replace(/(\d)\s*[,.]\s*(\d)/g, '$1,$2') // «23, 47» → «23,47»
    .split(/[\s\-–]+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}€]+|[^\p{L}\p{N}€,]+$/gu, '').replace(/,$/, ''))
    .filter(Boolean)

  // склеиваем «drei und zwanzig», «zwei hundert» в одно слово
  const merged: string[] = []
  for (const t of raw) {
    const prev = merged[merged.length - 1]
    const isWordNum = (x: string) =>
      parseGermanWord(x) !== null || CONNECTORS.has(x) || (x.endsWith('und') && parseGermanWord(x.slice(0, -3)) !== null)
    if (prev && isWordNum(t) && isWordNum(prev) && (CONNECTORS.has(t) || [...CONNECTORS].some((c) => prev.endsWith(c)))) {
      merged[merged.length - 1] = prev + t
    } else merged.push(t)
  }

  return merged.map((t): Tok => {
    if (EURO_WORDS.has(t)) return { kind: 'euro' }
    if (CENT_WORDS.has(t)) return { kind: 'cent' }
    if (t === 'komma') return { kind: 'komma' }
    const m = t.match(/^(\d+)(?:,(\d{1,2}))?$/)
    if (m) {
      const value = parseInt(m[1], 10)
      if (m[2] !== undefined) return { kind: 'num', value, decimal: parseInt(m[2].padEnd(2, '0'), 10) }
      return { kind: 'num', value }
    }
    const w = parseGermanWord(t.replace(/und$/, ''))
    if (w !== null) return { kind: 'num', value: w }
    return { kind: 'other' }
  })
}

/**
 * Достаёт сумму в центах из распознанной фразы.
 * «Das macht 23,47 €», «dreiundzwanzig Euro siebenundvierzig», «23 € 47», «zwei fünfzig», «47 Cent».
 */
export function parseAmount(text: string): number | null {
  const toks = tokenize(text)
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.kind !== 'num') continue
    if (t.decimal !== undefined) return t.value * 100 + t.decimal
    const next = toks[i + 1]
    const after = toks[i + 2]
    if (next?.kind === 'cent') return t.value < 100 ? t.value : null
    if ((next?.kind === 'euro' || next?.kind === 'komma') && after?.kind === 'num' && after.value < 100 && after.decimal === undefined) {
      return t.value * 100 + after.value
    }
    if (next?.kind === 'euro') return t.value * 100
    if (next?.kind === 'num' && next.value < 100 && next.decimal === undefined) return t.value * 100 + next.value
    return t.value * 100
  }
  return null
}
