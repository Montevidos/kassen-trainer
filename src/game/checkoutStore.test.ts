import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../speech/sfx', () => ({ sfx: new Proxy({}, { get: () => () => {} }) }))

import { useCheckout } from './checkoutStore'
import { optimalChange, bestChange, sum, smallestAsk } from '../engine/money'
import { setSettings } from '../store/storage'
import { ageOn } from '../engine/customer'
import type { ForcedScenario } from '../engine/customer'

const S = () => useCheckout.getState()

/** Играет «идеальным кассиром» до итогов смены. Возвращает пройденные шаги. */
function playCustomer(): string[] {
  const seen: string[] = []
  for (let guard = 0; guard < 3000; guard++) {
    vi.advanceTimersByTime(2500)
    const s = S()
    if (seen[seen.length - 1] !== s.step) seen.push(s.step)
    if (s.step === 'summary') break
    switch (s.step) {
      case 'paybackReply': s.scanPayback(); break
      case 'scan': {
        if (s.scanningUid || s.feedback) break
        if (s.pluFor) { s.enterPlu(s.pluFor.product.plu!); break }
        if (s.belt.length) { s.scanItem(s.belt[0].uid); break }
        if (s.customer!.wantsTuete && !s.lines.some((l) => l.kind === 'tuete')) s.addTuete()
        s.pressSumme()
        break
      }
      case 'ageDecide': {
        if (s.feedback) break
        const need = Math.max(...s.customer!.items.filter((i) => i.product.age).map((i) => i.product.age!))
        s.ageDecide(ageOn(s.customer!.birth!) >= need)
        break
      }
      case 'storno': {
        if (s.feedback) break
        const l = s.lines.find((x) => x.itemUid === s.customer!.stornoUid && x.kind === 'item')!
        s.stornoPick(l.id)
        break
      }
      case 'cashbackEnter': s.enterCashback(s.customer!.cashback); break
      case 'cash': {
        const fresh = sum(s.counter) - s.tendered
        if (!s.counter.length || fresh <= 0) break
        if (s.counter.some((d) => d >= 10000)) s.checkNote()
        S().enterGiven(fresh)
        break
      }
      case 'splitCard': s.enterSplitCard(s.amountDue() - s.tendered); break
      case 'change': {
        if (S().changeOk) break
        const ch = sum(s.counter) - s.amountDue()
        const denoms = s.trick.kind === 'wantsCoins' ? s.available().filter((d) => d < 500) : s.available()
        const pieces = bestChange(ch, denoms)
        if (!pieces) { s.openAskCoins(); break }
        pieces.forEach((d) => S().takeFromDrawer(d))
        S().giveTray()
        break
      }
      case 'askCoins': s.askCoins(smallestAsk(sum(s.counter) - s.amountDue(), s.available())!); break
      case 'cashbackGive': optimalChange(s.cashback).forEach((d) => S().takeFromDrawer(d)); S().giveTray(); break
      case 'exchange': if (!s.feedback) { [2000, 2000, 1000].forEach((d) => S().takeFromDrawer(d)); S().giveTray() } break
      case 'complaint': if (!s.feedback) s.complaintDecide(false); break
    }
  }
  return seen
}

describe('checkout store — идеальный кассир доходит до конца без ошибок', () => {
  beforeEach(() => vi.useFakeTimers())

  for (const level of [1, 2, 3] as const) {
    it(`уровень ${level}: 40 смен по 3 покупателя`, () => {
      setSettings({ level })
      for (let run = 0; run < 40; run++) {
        S().startShift({ count: 3 })
        playCustomer()
        expect(S().step).toBe('summary')
        const mistakes = S().results.flatMap((r) => r.mistakes)
        expect(mistakes).toEqual([])
        expect(S().results.every((r) => r.cashDiff === 0)).toBe(true)
      }
    })
  }

  const forced: ForcedScenario[] = ['tooLittle', 'claimsExact', 'coinPile', 'wantsCoins', 'split', 'complaint', 'exchange', 'shortCoins', 'coins', 'bigNote', 'age', 'ageMinor', 'storno', 'pfandbon', 'cashback', 'declined', 'plu', 'forgot']
  for (const f of forced) {
    it(`ситуация ${f}`, () => {
      setSettings({ level: 2 })
      for (let run = 0; run < 15; run++) {
        S().startShift({ forced: f, count: 1 })
        const seen = playCustomer()
        expect(S().step, seen.join('>')).toBe('summary')
        expect(S().results[0].mistakes, seen.join('>')).toEqual([])
        if (f === 'storno') expect(seen).toContain('storno')
        if (f === 'split') expect(seen, seen.join('>')).toContain('splitCard')
        if (f === 'complaint') expect(seen, seen.join('>') + ' trick=' + S().trick.kind).toContain('complaint')
        if (f === 'exchange') expect(seen).toContain('exchange')
        if (f === 'cashback') expect(seen).toContain('cashbackGive')
        if (f === 'declined') expect(seen.filter((x) => x === 'terminal').length).toBeGreaterThan(0)
      }
    })
  }
})
