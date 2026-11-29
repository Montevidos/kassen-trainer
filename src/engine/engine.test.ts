import { describe, expect, it } from 'vitest'
import { optimalChange, sum, generateCashPayment, seededRng, formatEuro } from './money'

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

