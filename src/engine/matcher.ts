import { normalizeDe } from './germanNumbers'

export function normalizePhrase(s: string): string {
  return normalizeDe(s).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

export const similarity = (a: string, b: string) => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1)

/** Какая доля слов эталона нашлась (нечётко) в сказанном. */
function tokenCoverage(said: string[], variant: string[]): number {
  if (!variant.length) return 0
  let hit = 0
  for (const v of variant) {
    const best = Math.max(0, ...said.map((s) => similarity(s, v)))
    if (best >= 0.75) hit += best
  }
  return hit / variant.length
}

export type MatchVerdict = 'ok' | 'close' | 'fail'
export interface MatchResult {
  verdict: MatchVerdict
  score: number
  best: string
  heard: string
}

/** Сравнивает распознанные варианты (alternatives) с допустимыми фразами. */
export function matchPhrase(heardAlternatives: string[], variants: string[]): MatchResult {
  let bestScore = 0
  let best = variants[0] ?? ''
  let heard = heardAlternatives[0] ?? ''
  for (const h of heardAlternatives) {
    const hn = normalizePhrase(h)
    const ht = hn.split(' ').filter(Boolean)
    for (const v of variants) {
      const vn = normalizePhrase(v)
      const score = Math.max(similarity(hn, vn), tokenCoverage(ht, vn.split(' ')))
      if (score > bestScore) {
        bestScore = score
        best = v
        heard = h
      }
    }
  }
  return { verdict: bestScore >= 0.8 ? 'ok' : bestScore >= 0.55 ? 'close' : 'fail', score: bestScore, best, heard }
}
