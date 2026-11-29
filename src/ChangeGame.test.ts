import { describe, expect, it } from 'vitest'
import { makeRound, type Kind } from './rounds'
import { bestChange, DRAWER_DENOMS, seededRng, sum } from './engine/money'

const KINDS: Kind[] = ['normal', 'coinsIn', 'late', 'shortDrawer', 'tooLittle', 'claimsExact', 'wantsCoins', 'exchange', 'bigNote', 'complaint']

describe('раунды тренажёра сдачи', () => {
  for (const level of [1, 2, 3] as const) {
    it(`уровень ${level}: платят то одной купюрой, то смесью — сдача с мелочью`, () => {
      const rng = seededRng(level * 7)
      let withCoins = 0
      let mixed = 0
      for (let i = 0; i < 2000; i++) {
        const r = makeRound(rng, level, 'normal')
        expect(sum(r.given)).toBeGreaterThan(r.total)
        // ничего лишнего: без любой купюры/монеты денег уже не хватило бы
        for (const d of r.given) expect(sum(r.given) - d).toBeLessThan(r.total)
        if ((sum(r.given) - r.total) % 500 !== 0) withCoins++
        if (r.given.length >= 2) mixed++
      }
      expect(withCoins / 2000).toBeGreaterThan(0.75)
      expect(mixed / 2000).toBeGreaterThan(0.35)
    })
  }

  for (const kind of KINDS) {
    it(`ситуация ${kind} всегда решаема`, () => {
      const rng = seededRng(kind.length * 31)
      for (let i = 0; i < 500; i++) {
        const r = makeRound(rng, 3, kind)
        expect(r.kind).toBe(kind)
        const all = sum(r.given) + sum(r.later)
        if (kind === 'tooLittle' || kind === 'claimsExact') {
          expect(sum(r.given)).toBeLessThan(r.total)
          expect(sum(r.given) + sum(r.rest)).toBeGreaterThanOrEqual(r.total)
          continue
        }
        if (kind === 'exchange') {
          expect(r.given).toEqual([5000])
          continue
        }
        expect(all).toBeGreaterThan(r.total)
        if (kind === 'shortDrawer') {
          const avail = DRAWER_DENOMS.filter((d) => !r.empty.includes(d))
          expect(bestChange(all - r.total, avail)).toBeNull()
          expect(r.askOptions.some((x) => bestChange(all - r.total + x, avail))).toBe(true)
          expect(r.askOptions.some((x) => !bestChange(all - r.total + x, avail))).toBe(true)
        }
        if (kind === 'wantsCoins') expect(all - r.total).toBeLessThan(1000)
      }
    })
  }
})
