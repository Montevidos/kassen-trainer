import { describe, expect, it } from 'vitest'
import { optimalChange, sum, generateCashPayment, seededRng, formatEuro } from './money'
import { intToGerman, euroToGerman, parseAmount, parseGermanWord } from './germanNumbers'
import { matchPhrase } from './matcher'

describe('money', () => {
  it('optimal change sums correctly for all amounts up to 200 €', () => {
    for (let c = 1; c <= 20000; c++) expect(sum(optimalChange(c))).toBe(c)
  })
  it('uses fewest pieces', () => {
    expect(optimalChange(248)).toEqual([200, 20, 20, 5, 2, 1])
    expect(optimalChange(1888)).toEqual([1000, 500, 200, 100, 50, 20, 10, 5, 2, 1])
  })
  it('payments always cover the total', () => {
    const rng = seededRng(42)
    for (let i = 0; i < 5000; i++) {
      const total = Math.floor(rng() * 15000) + 1
      for (const lvl of [1, 2, 3] as const) {
        const p = generateCashPayment(total, rng, lvl)
        expect(sum(p.pieces) + sum(p.lateCoins)).toBeGreaterThanOrEqual(total)
      }
    }
  })
  it('classic tricks', () => {
    expect(formatEuro(1252)).toBe('12,52 €')
  })
})

describe('german numbers', () => {
  it('words', () => {
    expect(intToGerman(47)).toBe('siebenundvierzig')
    expect(intToGerman(21)).toBe('einundzwanzig')
    expect(intToGerman(100)).toBe('einhundert')
    expect(intToGerman(316)).toBe('dreihundertsechzehn')
    expect(euroToGerman(2347)).toBe('dreiundzwanzig Euro siebenundvierzig')
    expect(euroToGerman(100)).toBe('ein Euro')
    expect(euroToGerman(5)).toBe('fünf Cent')
    expect(euroToGerman(1, true)).toBe('einen Cent')
  })
  it('round-trips 0..9999', () => {
    for (let n = 0; n < 10000; n++) expect(parseGermanWord(intToGerman(n))).toBe(n)
  })
  it('parses spoken amounts', () => {
    const cases: [string, number][] = [
      ['Das macht 23,47 €', 2347],
      ['das macht dreiundzwanzig Euro siebenundvierzig', 2347],
      ['Das macht 23 € 47', 2347],
      ['zwei fünfzig', 250],
      ['47 Cent', 47],
      ['drei und zwanzig Euro sieben und vierzig', 2347],
      ['Das macht einen Euro fünfzig', 150],
      ['Das macht 12 Euro', 1200],
      ['zwölf Komma fünfundneunzig', 1295],
      ['Das macht 5.99', 599],
      ['einhundertzwanzig Euro', 12000],
      ['hundert zwanzig Euro', 12000],
    ]
    for (const [t, c] of cases) expect(parseAmount(t), t).toBe(c)
  })
  it('every amount spoken in words is parsed back', () => {
    for (let c = 1; c <= 30000; c += 7) {
      expect(parseAmount(`Das macht ${euroToGerman(c)}`)).toBe(c)
    }
  })
})

describe('matcher', () => {
  it('accepts close variants', () => {
    expect(matchPhrase(['Schönen Tag noch'], ['Schönen Tag noch!']).verdict).toBe('ok')
    expect(matchPhrase(['schöne tag noch'], ['Schönen Tag noch']).verdict).toBe('ok')
    expect(matchPhrase(['Haben Sie Payback'], ['Haben Sie eine Payback-Karte?', 'Haben Sie Payback?']).verdict).toBe('ok')
    expect(matchPhrase(['ich möchte eine pizza'], ['Darf ich Ihren Ausweis sehen?']).verdict).toBe('fail')
  })
})

import { bestChange, smallestAsk, DRAWER_DENOMS } from './money'
describe('short coins', () => {
  const noSmall = DRAWER_DENOMS.filter((d) => d !== 1 && d !== 2)
  it('bestChange matches greedy when all denoms present', () => {
    for (let c = 1; c <= 3000; c += 13) expect(bestChange(c, DRAWER_DENOMS)).toEqual(optimalChange(c))
  })
  it('detects impossible change and finds what to ask', () => {
    expect(bestChange(253, noSmall)).toBeNull() // 2,53 без 1 и 2 ct не собрать
    expect(smallestAsk(253, noSmall)).toBe(2) // попросить 2 ct → 2,55
  })
})
