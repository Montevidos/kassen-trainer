import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../speech/sfx', () => ({ sfx: new Proxy({}, { get: () => () => {} }) }))

import { useCheckout } from './checkoutStore'
import { optimalChange, bestChange, sum, smallestAsk } from '../engine/money'
import { setSettings } from '../store/storage'
import { ageOn } from '../engine/customer'
import type { ForcedScenario } from '../engine/customer'

const S = () => useCheckout.getState()

/** Играет одного покупателя «идеальным кассиром». Возвращает пройденные шаги. */
function playCustomer(): string[] {
  const seen: string[] = []
  for (let guard = 0; guard < 2000; guard++) {
    vi.advanceTimersByTime(4000)
    const s = S()
    seen.push(s.step)
    if (s.step === 'summary') break
    switch (s.step) {
      case 'arrive': case 'leave': case 'terminal': case 'paybackReply':
        if (s.step === 'paybackReply' && s.customer?.payback) s.scanPayback()
        break
      case 'scan': {
        if (s.pluFor) { s.enterPlu(s.pluFor.product.plu!); break }
        if (s.belt.length) { s.scanItem(s.belt[0].uid); break }
        if (s.customer!.wantsTuete && !s.lines.some((l) => l.kind === 'tuete')) s.addTuete()
        s.pressSumme()
        break
      }
      case 'ageDecide': {
        const need = Math.max(...s.customer!.items.filter((i) => i.product.age).map((i) => i.product.age!))
        s.ageDecide(ageOn(s.customer!.birth!) >= need)
        break
      }
      case 'storno': {
        const l = s.lines.find((x) => x.itemUid === s.customer!.stornoUid && x.kind === 'item')!
        s.stornoPick(l.id)
        break
      }
      case 'cashbackEnter': s.enterCashback(s.customer!.cashback); break
      case 'cash': {
        if (!s.counter.length) break
        if (s.counter.some((d) => d >= 10000)) s.checkNote()
        S().enterGiven(sum(S().counter))
        break
      }
      case 'change': {
        if (S().changeOk) break
        const ch = sum(s.counter) - s.amountDue()
        const pieces = bestChange(ch, s.available())
        if (!pieces) { s.openAskCoins(); break }
        pieces.forEach((d) => S().takeFromDrawer(d))
        S().giveTray()
        break
      }
      case 'askCoins': s.askCoins(smallestAsk(sum(s.counter) - s.amountDue(), s.available())!); break
      case 'cashbackGive': optimalChange(s.cashback).forEach((d) => S().takeFromDrawer(d)); S().giveTray(); break
      case 'bonReply': s.handBon(!!s.customer?.wantsBon); break
      case 'ageAsk': case 'ageRefuse': case 'greet': case 'payback': case 'wo': case 'faster': case 'stornoSay':
      case 'total': case 'payMethod': case 'forgot': case 'cashbackAsk': case 'card': case 'declined':
      case 'askCoinsSay': case 'changeSay': case 'passt': case 'bon': case 'bye':
        s.taskDone('ok')
        break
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

  const forced: ForcedScenario[] = ['shortCoins', 'coins', 'bigNote', 'age', 'ageMinor', 'storno', 'pfandbon', 'cashback', 'declined', 'plu', 'wo', 'forgot']
  for (const f of forced) {
    it(`ситуация ${f}`, () => {
      setSettings({ level: 2 })
      for (let run = 0; run < 15; run++) {
        S().startShift({ forced: f, count: 1 })
        const seen = playCustomer()
        expect(S().step, seen.join('>')).toBe('summary')
        expect(S().results[0].mistakes).toEqual([])
        if (f === 'storno') expect(seen).toContain('stornoSay')
        if (f === 'cashback') expect(seen).toContain('cashbackGive')
        if (f === 'declined') expect(seen).toContain('declined')
      }
    })
  }
})
