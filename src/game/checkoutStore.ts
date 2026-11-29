// Логика кассы: пробивание, деньги и каверзные ситуации со сдачей. Общий стор для 3D-сцены и HUD.
// Речь кассира не проверяется — суть тренажёра в счёте и в том, чтобы не растеряться.
import { create } from 'zustand'
import { ageOn, generateCustomer, type BasketItem, type Customer, type ForcedScenario, type MoneyTrick } from '../engine/customer'
import {
  bestChange, chance, COINS, describePieces, DRAWER_DENOMS, formatEuro, generateCashPayment, NOTES, optimalChange,
  pick, seededRng, sum, type CashPayment, type Rng,
} from '../engine/money'
import { euroToGerman } from '../engine/germanNumbers'
import { TUETE, type Product } from '../data/products'
import { CUSTOMER_VOICE, COLLEAGUE_VOICE, customerClipId, type VoiceId } from '../data/voiceLines'
import { addMistake, addShift, MISTAKE_RU, type MistakeKind } from '../store/progress'
import { getSettings } from '../store/storage'
import type { RegLine } from '../components/Register'
import { sfx } from '../speech/sfx'

export type Step =
  | 'arrive' | 'paybackReply' | 'scan' | 'ageDecide' | 'storno'
  | 'cashbackEnter' | 'terminal' | 'splitCard' | 'cashbackGive'
  | 'cash' | 'change' | 'askCoins' | 'complaint' | 'exchange'
  | 'bye' | 'summary'

export type CamView = 'counter' | 'drawer' | 'customer'
export type Hand = null | 'payback' | 'phone' | 'id' | 'card' | 'money' | 'coins'

export interface Said { de: string; ru: string; clip: string; who: 'customer' | 'colleague' }

export interface CustomerResult {
  points: number
  maxPoints: number
  mistakes: { kind: MistakeKind; text: string }[]
  cashDiff: number
  seconds: number
}

interface Trick {
  kind: MoneyTrick | null
  rest: number[] // что покупатель доложит, если дал мало
  restGiven: boolean
  splitCash: number // часть наличными при «остальное картой»
}

const PFANDBON = (cents: number): Product => ({ id: 'pfandbon', emoji: '🧾', de: 'Pfandbon', ru: 'Чек за тару', price: -cents, cat: 'sonst' })
const NO_TRICK: Trick = { kind: null, rest: [], restGiven: false, splitCash: 0 }

interface State {
  level: 1 | 2 | 3
  forced?: ForcedScenario
  total: number
  idx: number
  results: CustomerResult[]
  rng: Rng
  token: number
  customer: Customer | null
  phase: 'away' | 'walking' | 'here' | 'leaving'
  step: Step
  said: Said | null
  saidSeq: number
  hand: Hand
  cam: CamView
  lines: RegLine[]
  belt: BasketItem[]
  bagged: BasketItem[]
  scanningUid: string | null
  mult: number
  pluFor: BasketItem | null
  pendingAge: BasketItem | null
  ageState: 'unchecked' | 'ok' | 'refused'
  stornoDone: boolean
  events: string[]
  warn: string | null
  feedback: { kind: 'ok' | 'close' | 'fail' | 'info'; text: string } | null
  cashback: number
  payment: CashPayment | null
  trick: Trick
  counter: number[]
  tendered: number // сколько уже введено как «BAR»
  entered: number | null
  noteChecked: boolean
  changeOk: boolean
  lateNotice: boolean
  terminalMsg: string
  terminalAmount: number
  emptyDenoms: number[]
  askCents: number
  tray: number[]
  lastGiven: number[]
  drawerOpen: boolean
  startedAt: number
  score: { points: number; max: number; mistakes: CustomerResult['mistakes']; cashDiff: number; changeAttempted: boolean }
}

interface Actions {
  startShift: (opts: { forced?: ForcedScenario; count?: number }) => void
  nextCustomer: () => void
  scanItem: (uid: string) => void
  enterPlu: (code: number) => void
  cancelPlu: () => void
  cycleMult: () => void
  addTuete: () => void
  pressSumme: () => void
  scanPayback: () => void
  ageDecide: (allow: boolean) => void
  stornoPick: (lineId: string) => void
  enterCashback: (v: number) => void
  checkNote: () => void
  enterGiven: (v: number) => void
  enterSplitCard: (v: number) => void
  takeFromDrawer: (d: number) => void
  returnFromTray: (i: number) => void
  clearTray: () => void
  giveTray: () => void
  openAskCoins: () => void
  backToDrawer: () => void
  askCoins: (v: number) => void
  complaintDecide: (customerRight: boolean) => void
  setCam: (c: CamView) => void
  available: () => number[]
  amountDue: () => number
  counterSum: () => number
}

/** Случайная горсть монет на нужную сумму (как высыпают из кошелька). */
function coinHandful(cents: number, rng: Rng): number[] {
  const out: number[] = []
  let rest = cents
  while (rest > 0) {
    const options = COINS.filter((c) => c <= rest && c <= 200)
    const big = options.filter((c) => c >= 10)
    const c = big.length && rest > 30 ? pick(rng, big) : options[0]
    out.push(c)
    rest -= c
  }
  return out
}

export const useCheckout = create<State & Actions>((set, get) => {
  const later = (fn: () => void, ms: number) => {
    const tok = get().token
    setTimeout(() => {
      if (get().token === tok) fn()
    }, ms)
  }
  const say = (id: string) => {
    const c = get().customer
    const l = CUSTOMER_VOICE[id]
    if (!c || !l) return
    set((s) => ({ said: { de: l.de, ru: l.ru, clip: customerClipId(id, c.persona.voice as VoiceId), who: 'customer' }, saidSeq: s.saidSeq + 1 }))
  }
  const sayColleague = (id: string) => {
    const l = COLLEAGUE_VOICE[id]
    set((s) => ({ said: { de: l.de, ru: l.ru, clip: `col-${id}`, who: 'colleague' }, saidSeq: s.saidSeq + 1 }))
  }
  const go = (step: Step, line?: string) => {
    if (line) say(line)
    set({ step, warn: null, feedback: null })
  }
  const mistake = (kind: MistakeKind, text?: string) => {
    addMistake(kind)
    get().score.mistakes.push({ kind, text: text ?? MISTAKE_RU[kind] })
  }
  const award = (ok: boolean, pts = 10) => {
    const sc = get().score
    sc.max += pts
    if (ok) sc.points += pts
  }
  const total = () => get().lines.filter((l) => !l.voided).reduce((a, l) => a + l.price, 0)
  const markEvent = (k: string) => set((s) => ({ events: [...s.events, k] }))
  const hasEvent = (k: string) => get().events.includes(k)
  const isForced = (k: ForcedScenario) => get().forced === k

  const addLinesFor = (it: BasketItem, units: number, note?: string) => {
    const pr = it.product
    const unitPrice = pr.perKg ? Math.round((pr.price * (it.weightG ?? 1000)) / 1000) : pr.price
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const newLines: RegLine[] = [{
      id: `${it.uid}-${stamp}`, label: pr.id === 'pfandbon' ? 'Leergutbon' : pr.de, qty: units, price: unitPrice * units,
      kind: pr.id === 'pfandbon' ? 'pfandbon' : 'item', itemUid: it.uid, note,
    }]
    if (pr.pfand) newLines.push({ id: `${it.uid}-pf-${stamp}`, label: `Pfand ${formatEuro(pr.pfand, false)}`, qty: units, price: pr.pfand * units, kind: 'pfand', itemUid: it.uid })
    set({ scanningUid: it.uid })
    later(() => {
      sfx.beep()
      set((s) => {
        const rest = s.belt.flatMap((r) => (r.uid !== it.uid ? [r] : r.qty - units > 0 ? [{ ...r, qty: r.qty - units }] : []))
        const prev = s.bagged.find((b) => b.uid === it.uid)
        const bagged = prev ? s.bagged.map((b) => (b.uid === it.uid ? { ...b, qty: b.qty + units } : b)) : [...s.bagged, { ...it, qty: units }]
        return { lines: [...s.lines, ...newLines], belt: rest, bagged, scanningUid: null, mult: 1 }
      })
      checkStorno()
    }, 380)
  }

  const checkStorno = () => {
    const s = get()
    const c = s.customer
    if (!c || s.step !== 'scan' || !c.stornoUid || s.stornoDone || hasEvent('storno')) return
    const n = s.lines.filter((l) => l.kind === 'item' && !l.voided).length
    const scanned = s.lines.some((l) => l.itemUid === c.stornoUid && !l.voided)
    if (scanned && (n >= 3 || s.belt.length === 0)) {
      markEvent('storno')
      later(() => go('storno', 'storno'), 500)
    }
  }

  const scanIntro = () => {
    const c = get().customer!
    return c.pfandbon && c.wantsTuete ? 'intro_pfand_tuete' : c.pfandbon ? 'intro_pfand' : c.wantsTuete ? 'intro_tuete' : 'intro_all'
  }

  /** Какую каверзу устроит покупатель при оплате наличными. */
  const pickCashTrick = (): MoneyTrick | null => {
    const s = get()
    const f = s.forced
    if (f === 'tooLittle' || f === 'claimsExact' || f === 'coinPile' || f === 'wantsCoins' || f === 'complaint') return f
    if (f) return null
    const p = s.level === 1 ? 0.35 : s.level === 2 ? 0.6 : 0.85
    if (!chance(s.rng, p)) return null
    return pick(s.rng, s.level === 1 ? (['tooLittle', 'coinPile', 'claimsExact'] as const) : (['tooLittle', 'claimsExact', 'coinPile', 'wantsCoins', 'complaint', 'tooLittle', 'claimsExact'] as const))
  }

  const startCash = () => {
    const s = get()
    const c = s.customer!
    const due = total()
    let pay = generateCashPayment(due, s.rng, s.level)
    if (s.forced === 'bigNote' || s.forced === 'coins') {
      const want = s.forced === 'bigNote' ? 'bigNote' : 'roundCoins'
      for (let i = 0; i < 60 && (pay.style !== want || (s.forced === 'coins' && !pay.lateCoins.length)); i++) pay = generateCashPayment(due, s.rng, 3)
    }
    if (!s.forced && s.level >= 2 && chance(s.rng, s.level === 2 ? 0.15 : 0.25)) c.shortCoins = true
    let trick: Trick = { ...NO_TRICK, kind: c.shortCoins || s.forced === 'bigNote' || s.forced === 'coins' ? null : pickCashTrick() }
    let line = pay.style === 'exact' ? 'cash_exact' : pay.style === 'roundCoins' ? 'cash_round' : pay.style === 'noteAndCoins' ? 'cash_fiver'
      : pay.style === 'bigNote' ? (pay.pieces[0] === 20000 ? 'cash_big_200' : pay.pieces[0] === 10000 ? 'cash_big_100' : 'cash_big_50') : 'pay_bar'

    switch (trick.kind) {
      case 'tooLittle': {
        // дал меньше, чем нужно — потом доложит
        let partial = due >= 500 ? optimalChange(Math.floor(due / 500) * 500, NOTES) : optimalChange(Math.floor(due / 100) * 100, COINS)
        if (sum(partial) === due) partial = partial.slice(0, -1)
        if (!partial.length || sum(partial) >= due) { trick = { ...NO_TRICK }; break }
        pay = { style: 'nextNote', pieces: partial, lateCoins: [] }
        trick.rest = generateCashPayment(due - sum(partial), s.rng, 1).pieces
        line = 'pay_bar'
        break
      }
      case 'claimsExact': {
        // «passt genau» — а одной монеты не хватает
        const exact = optimalChange(due, [...NOTES, ...COINS])
        const i = exact.findIndex((d) => d <= 50 && d > 1)
        if (i < 0) { trick = { ...NO_TRICK }; break }
        const smaller = COINS.find((d) => d < exact[i])!
        const pieces = [...exact]
        pieces[i] = smaller
        pay = { style: 'exact', pieces, lateCoins: [] }
        trick.rest = optimalChange(due - sum(pieces), COINS)
        line = 'claims_exact'
        break
      }
      case 'coinPile': {
        if (due > 2500) { trick = { ...NO_TRICK }; break }
        const totalGiven = Math.ceil(due / 10) * 10
        pay = { style: 'exact', pieces: coinHandful(totalGiven, s.rng), lateCoins: [] }
        line = 'coin_pile'
        break
      }
      case 'wantsCoins': {
        for (let i = 0; i < 40 && !(sum(pay.pieces) - due > 0 && sum(pay.pieces) - due < 1000 && !pay.lateCoins.length); i++) pay = generateCashPayment(due, s.rng, 1)
        if (sum(pay.pieces) - due <= 0 || sum(pay.pieces) - due >= 1000 || pay.lateCoins.length) {
          pay = { style: 'nextNote', pieces: optimalChange(Math.ceil((due + 1) / 500) * 500, NOTES), lateCoins: [] }
        }
        line = 'wants_coins'
        break
      }
      case 'complaint': {
        for (let i = 0; i < 40 && (sum(pay.pieces) - due <= 0 || pay.lateCoins.length); i++) pay = generateCashPayment(due, s.rng, 1)
        if (sum(pay.pieces) - due <= 0 || pay.lateCoins.length) pay = { style: 'nextNote', pieces: optimalChange(Math.ceil((due + 1) / 500) * 500, NOTES), lateCoins: [] }
        line = 'pay_bar'
        break
      }
    }

    let empty: number[] = []
    if (c.shortCoins) {
      const shortFor = (pieces: number[]) => {
        const ch = sum(pieces) - due
        if (ch <= 0) return []
        const used = optimalChange(ch).filter((d) => d <= 20)
        if (!used.length) return []
        const min = Math.min(...used)
        const e: number[] = []
        for (const d of [1, 2, 5, 10, 20]) {
          e.push(d)
          if (d >= min && !bestChange(ch, DRAWER_DENOMS.filter((x) => !e.includes(x)))) return e
        }
        return []
      }
      if (s.forced === 'shortCoins') {
        for (let i = 0; i < 60 && (pay.lateCoins.length || !shortFor(pay.pieces).length); i++) pay = generateCashPayment(due, s.rng, 1)
      }
      empty = pay.lateCoins.length ? [] : shortFor(pay.pieces)
    }

    set({ payment: pay, trick, counter: [], tendered: 0, entered: null, noteChecked: false, emptyDenoms: empty, hand: 'money', lateNotice: false })
    go('cash', line)
    later(() => set({ counter: pay.pieces, hand: null }), 900)
    if (pay.lateCoins.length) {
      later(() => {
        const st = get()
        if (st.step === 'cash' && st.counter.length === pay.pieces.length && st.tendered === 0) {
          set((x) => ({ counter: [...x.counter, ...pay.lateCoins] }))
          say('late_coins')
        }
      }, 3600)
    }
  }

  const startPayment = () => {
    const s = get()
    const c = s.customer!
    const due = total()
    if (c.pay === 'card') {
      if (c.event === 'forgot' && !hasEvent('forgot')) {
        markEvent('forgot')
        say('forgot')
        return later(() => { say('forgot_phone'); later(() => runTerminal(due), 1200) }, 2200)
      }
      const wantSplit = isForced('split') || (!s.forced && s.level >= 2 && chance(s.rng, 0.4))
      const splitCash = due > 3000 ? 2000 : due > 1500 ? 1000 : due > 700 ? 500 : 0
      if (wantSplit && splitCash) {
        set({ trick: { ...NO_TRICK, kind: 'split', splitCash }, counter: [], tendered: 0, entered: null, hand: 'money', payment: null, emptyDenoms: [] })
        go('cash', splitCash === 2000 ? 'split_20' : splitCash === 1000 ? 'split_10' : 'split_5')
        later(() => set({ counter: [splitCash], hand: null }), 900)
        return
      }
      if (c.cashback) return go('cashbackEnter', c.cashback >= 10000 ? 'cashback_100' : c.cashback >= 5000 ? 'cashback_50' : 'cashback_20')
      say('pay_card')
      return later(() => runTerminal(due), 900)
    }
    startCash()
  }

  const runTerminal = (amount: number) => {
    const c = get().customer!
    set({ hand: c.payback === 'app' ? 'phone' : 'card', terminalMsg: 'Bitte Karte vorhalten…', terminalAmount: amount })
    go('terminal', c.payback === 'app' ? 'pay_phone' : 'so_bitte')
    later(() => set({ terminalMsg: 'Verbindung wird aufgebaut…' }), 1000)
    later(() => {
      const split = get().trick.kind === 'split'
      if (c.cardDeclined && !split && !hasEvent('declined')) {
        markEvent('declined')
        sfx.error()
        set({ terminalMsg: '❌ Zahlung abgelehnt', hand: null })
        later(() => {
          if (get().cashback) set((x) => ({ lines: x.lines.filter((l) => l.kind !== 'cashback'), cashback: 0 }))
          say('declined_cash')
          later(startCash, 1600)
        }, 1200)
      } else {
        sfx.ok()
        set({ terminalMsg: '✅ Zahlung erfolgt', hand: null })
        later(() => {
          if (get().cashback) {
            set({ drawerOpen: true, cam: 'drawer', tray: [] })
            sfx.drawer()
            go('cashbackGive', 'cashback_give')
          } else bye()
        }, 900)
      }
    }, 2400)
  }

  const bye = (line?: string) => {
    set({ step: 'bye', hand: null, cam: 'counter', drawerOpen: false, tray: [] })
    if (line === 'complaint_sorry' || line === 'danke_schoen') later(() => say(line), 300)
    later(finishCustomer, line ? 2000 : 1300)
  }

  const finishCustomer = () => {
    const s = get()
    const r: CustomerResult = { points: s.score.points, maxPoints: s.score.max, mistakes: s.score.mistakes, cashDiff: s.score.cashDiff, seconds: Math.round((Date.now() - s.startedAt) / 1000) }
    const results = [...s.results, r]
    set({ results, phase: 'leaving', hand: null, cam: 'counter', drawerOpen: false })
    later(() => {
      if (results.length >= get().total) {
        if (!get().forced) {
          addShift({
            date: new Date().toISOString(), level: get().level, customers: results.length,
            seconds: results.reduce((a, x) => a + x.seconds, 0),
            score: Math.round((results.reduce((a, x) => a + x.points, 0) / Math.max(1, results.reduce((a, x) => a + x.maxPoints, 0))) * 100),
            mistakes: results.reduce((a, x) => a + x.mistakes.length, 0),
            cashDiff: results.reduce((a, x) => a + x.cashDiff, 0),
          })
        }
        set({ step: 'summary', phase: 'away', customer: null })
      } else {
        set((x) => ({ idx: x.idx + 1 }))
        get().nextCustomer()
      }
    }, 1600)
  }

  /** Товары пробиваются сами, одна позиция за другой. */
  const autoScan = () => {
    const s = get()
    if (s.step !== 'scan') return
    const it = s.belt[0]
    if (!it) {
      if (total() <= 0) return bye('na_gut')
      set({ step: 'cash', warn: null, payment: null, counter: [] })
      return later(startPayment, 700)
    }
    addLinesFor(it, it.qty, it.weightG ? `${(it.weightG / 1000).toLocaleString('de-DE', { minimumFractionDigits: 3 })} kg` : undefined)
    later(autoScan, 520)
  }

  const startExchange = () => {
    say('exchange')
    later(() => {
      sfx.drawer()
      set({ counter: [5000], drawerOpen: true, cam: 'drawer', tray: [], step: 'exchange', warn: null, feedback: null })
    }, 1600)
  }

  return {
    level: 1, total: 4, idx: 0, results: [], rng: seededRng(1), token: 0,
    customer: null, phase: 'away', step: 'arrive', said: null, saidSeq: 0, hand: null, cam: 'counter',
    lines: [], belt: [], bagged: [], scanningUid: null, mult: 1, pluFor: null, pendingAge: null, ageState: 'unchecked',
    stornoDone: false, events: [], warn: null, feedback: null, cashback: 0, payment: null, trick: NO_TRICK, counter: [],
    tendered: 0, entered: null, noteChecked: false, changeOk: false, lateNotice: false, terminalMsg: '', terminalAmount: 0,
    emptyDenoms: [], askCents: 0, tray: [], lastGiven: [], drawerOpen: false, startedAt: Date.now(),
    score: { points: 0, max: 0, mistakes: [], cashDiff: 0, changeAttempted: false },

    available: () => DRAWER_DENOMS.filter((d) => !get().emptyDenoms.includes(d)),
    amountDue: () => total(),
    counterSum: () => sum(get().counter),

    startShift: ({ forced, count }) => {
      const level = getSettings().level
      const n = count ?? (level === 1 ? 6 : level === 2 ? 8 : 10)
      set({ level, forced, total: n, idx: 0, results: [], rng: seededRng(Date.now() % 1e9) })
      get().nextCustomer()
    },

    nextCustomer: () => {
      const s = get()
      const lvl = s.forced === 'ageMinor' || s.forced === 'age' ? (Math.max(2, s.level) as 2 | 3) : s.level
      const c = generateCustomer(s.idx + 1, lvl, s.rng, s.forced)
      // только расчёт: без Payback, пакетов, сторно, возраста и лишних разговоров
      c.payback = null
      c.wantsTuete = false
      c.stornoUid = null
      c.event = null
      c.birth = null
      c.items = c.items.filter((i) => !i.product.age)
      if (!c.items.length) c.items = generateCustomer(s.idx + 1, 1, s.rng).items.filter((i) => !i.product.age)
      const cardForced = s.forced === 'split' || s.forced === 'cashback' || s.forced === 'declined'
      if (!s.forced) {
        // в основном наличные — именно там вся сложность
        c.pay = chance(s.rng, s.level === 1 ? 0.08 : 0.15) ? 'card' : 'cash'
        c.cashback = c.pay === 'card' && chance(s.rng, 0.4) ? c.cashback || pick(s.rng, [2000, 5000, 10000]) : 0
      } else if (!cardForced) c.pay = 'cash'
      if (s.forced === 'exchange') {
        c.items = []
        c.pfandbon = 0
      }
      const belt = [...c.items]
      if (c.pfandbon) belt.push({ uid: 'pfandbon', product: PFANDBON(c.pfandbon), qty: 1 })
      set({
        token: s.token + 1, customer: c, phase: 'walking', step: 'arrive', said: null, hand: null, cam: 'counter',
        lines: [], belt, bagged: [], scanningUid: null, mult: 1, pluFor: null, pendingAge: null, ageState: 'unchecked',
        stornoDone: false, events: [], warn: null, feedback: null, cashback: 0, payment: null, trick: NO_TRICK, counter: [],
        tendered: 0, entered: null, noteChecked: false, changeOk: false, lateNotice: false, terminalMsg: '', terminalAmount: 0,
        emptyDenoms: [], askCents: 0, tray: [], lastGiven: [], drawerOpen: false, startedAt: Date.now(),
        score: { points: 0, max: 0, mistakes: [], cashDiff: 0, changeAttempted: false },
      })
      later(() => {
        set({ phase: 'here' })
        if (s.forced === 'exchange') return startExchange()
        set({ step: 'scan', warn: null, feedback: null })
        later(autoScan, 400)
      }, 1800)
    },

    scanPayback: () => {
      if (get().step !== 'paybackReply') return
      sfx.beep()
      set((x) => ({ lines: [...x.lines, { id: 'payback', label: 'PAYBACK erfasst', qty: 1, price: 0, kind: 'payback' }], hand: null }))
      go('scan', scanIntro())
    },

    scanItem: (uid) => {
      const s = get()
      if (s.step !== 'scan' || s.scanningUid || s.pluFor) return
      const it = s.belt.find((b) => b.uid === uid)
      if (!it) return
      const young = s.customer?.birth ? ageOn(s.customer.birth) < 26 : false
      if (it.product.age && young && s.ageState === 'unchecked') {
        set({ pendingAge: it, hand: 'id', cam: 'customer' })
        return go('ageDecide', 'age_show')
      }
      if (it.product.plu) return set({ pluFor: it, warn: null })
      addLinesFor(it, Math.min(s.mult, it.qty))
    },

    enterPlu: (code) => {
      const { pluFor, mult } = get()
      if (!pluFor) return
      if (code !== pluFor.product.plu) {
        sfx.error()
        mistake('plu', `Неверный PLU для «${pluFor.product.de}»: ввела ${code || '—'}, нужно ${pluFor.product.plu}`)
        return set({ warn: `Код ${code || '—'} не подходит. «${pluFor.product.de}» = ${pluFor.product.plu}.` })
      }
      set({ pluFor: null, warn: null })
      addLinesFor(pluFor, pluFor.product.perKg ? 1 : Math.min(mult, pluFor.qty),
        pluFor.weightG ? `${(pluFor.weightG / 1000).toLocaleString('de-DE', { minimumFractionDigits: 3 })} kg` : undefined)
    },
    cancelPlu: () => set({ pluFor: null, warn: null }),
    cycleMult: () => set((x) => ({ mult: x.mult >= 6 ? 1 : x.mult + 1 })),
    addTuete: () => {
      if (get().step !== 'scan') return
      sfx.beep()
      set((x) => ({ lines: [...x.lines, { id: `t${Date.now()}`, label: TUETE.de, qty: 1, price: TUETE.price, kind: 'tuete' }] }))
    },
    pressSumme: () => {
      const s = get()
      if (s.step !== 'scan') return
      if (s.belt.length) {
        sfx.error()
        return set({ warn: 'На ленте ещё есть товары — сначала пробей всё.' })
      }
      if (s.customer!.wantsTuete && !s.lines.some((l) => l.kind === 'tuete' && !l.voided)) {
        sfx.error()
        if (!hasEvent('tueteWarn')) {
          markEvent('tueteWarn')
          mistake('missedTuete')
        }
        return set({ warn: 'Покупатель просил пакет («eine Tüte») — пробей его кнопкой 🛍️.' })
      }
      if (total() <= 0) return bye('na_gut')
      say('was_macht')
      set({ step: 'cash', warn: null, payment: null, counter: [] })
      later(startPayment, 1200)
    },

    ageDecide: (allow) => {
      const s = get()
      const c = s.customer!
      const need = Math.max(...c.items.filter((i) => i.product.age).map((i) => i.product.age!))
      const age = ageOn(c.birth!)
      const correct = allow === age >= need
      award(correct, 15)
      if (!correct) mistake('age', `Покупателю ${age} лет, нужно ${need}+ — ${allow ? 'продавать было нельзя' : 'продавать было можно'}`)
      set({ feedback: { kind: correct ? 'ok' : 'fail', text: `Покупателю ${age} (лет). ${age >= need ? `Можно: нужно ${need}+.` : `Нельзя: нужно ${need}+.`}` } })
      const it = s.pendingAge!
      later(() => {
        set({ hand: null, cam: 'counter' })
        if (age >= need) {
          set({ ageState: 'ok', pendingAge: null })
          go('scan', 'danke')
          addLinesFor(it, Math.min(get().mult, it.qty))
        } else {
          set((x) => ({
            ageState: 'refused', pendingAge: null,
            belt: x.belt.filter((b) => !b.product.age),
            lines: x.lines.map((l) => (c.items.find((i) => i.uid === l.itemUid)?.product.age ? { ...l, voided: true } : l)),
          }))
          go('scan', 'age_refused')
        }
      }, 1800)
    },

    stornoPick: (lineId) => {
      const s = get()
      const l = s.lines.find((x) => x.id === lineId)
      if (!l) return
      if (l.itemUid === s.customer!.stornoUid) {
        award(true, 10)
        set({ warn: null, feedback: { kind: 'info', text: 'Коллега идёт со своим ключом для сторно…' } })
        later(() => {
          sfx.beep()
          set((x) => ({
            lines: x.lines.map((y) => (y.itemUid === s.customer!.stornoUid ? { ...y, voided: true } : y)), stornoDone: true,
            bagged: x.bagged.filter((b) => b.uid !== s.customer!.stornoUid), step: 'scan', feedback: null,
          }))
          sayColleague('storno_done')
        }, 1200)
      } else {
        sfx.error()
        mistake('storno', `Выбрала для сторно не ту позицию: «${l.label}»`)
        set({ warn: 'Нет — покупатель показывает на другой товар (он подсвечен).' })
      }
    },

    enterCashback: (v) => {
      const c = get().customer!
      if (v !== c.cashback) {
        sfx.error()
        mistake('numbersHear', `Выдача наличных: ввела ${formatEuro(v)}, а нужно ${formatEuro(c.cashback)}`)
        return set({ warn: `Нет, покупатель сказал «${euroToGerman(c.cashback)}» = ${formatEuro(c.cashback)}.` })
      }
      award(true, 10)
      sfx.beep()
      set((x) => ({ cashback: v, lines: [...x.lines, { id: 'cb', label: 'Bargeldauszahlung', qty: 1, price: v, kind: 'cashback' }] }))
      say('danke')
      later(() => runTerminal(total()), 800)
    },

    checkNote: () => {
      sfx.ok()
      set({ noteChecked: true, warn: null })
    },

    enterGiven: (v) => {
      const s = get()
      const due = total()
      const counterSum = sum(s.counter)
      const fresh = counterSum - s.tendered
      if (!s.counter.length || fresh <= 0) return set({ warn: 'Подожди, покупатель ещё не положил деньги.' })
      if (s.counter.some((d) => d >= 10000) && !s.noteChecked && s.level >= 2) {
        mistake('falsche', 'Не проверила крупную купюру (100 € и больше нужно проверять)')
        sfx.error()
        return set({ warn: 'Крупную купюру нужно сначала проверить (кнопка 🔍).' })
      }
      if (v !== fresh) {
        sfx.error()
        award(false, 5)
        mistake('entry', `Ввела ${formatEuro(v)}, а на столе ${formatEuro(fresh)}${s.tendered ? ' (новые деньги)' : ''}`)
        return set({ warn: `Посчитай ещё раз деньги на столе${s.tendered ? ', которые покупатель доложил' : ''}: там ${s.level === 1 ? formatEuro(fresh) : 'другая сумма'}.` })
      }
      award(true, 5)
      sfx.key()
      const tendered = s.tendered + v
      set({ tendered, entered: tendered, warn: null })

      if (tendered < due) {
        if (s.trick.kind === 'split') {
          set({ step: 'splitCard', feedback: { kind: 'info', text: `Наличными ${formatEuro(tendered)}. Остаток пойдёт на карту.` } })
          return
        }
        set({ feedback: { kind: 'info', text: `Касса: Restbetrag ${formatEuro(due - tendered)} — денег не хватает!` } })
        if (s.trick.rest.length && !s.trick.restGiven) {
          later(() => {
            set((x) => ({ counter: [...x.counter, ...x.trick.rest], trick: { ...x.trick, restGiven: true } }))
            say('too_little_rest')
          }, 1500)
        }
        return
      }
      sfx.drawer()
      set({ drawerOpen: true, feedback: null })
      const pay = s.payment
      if (pay?.lateCoins.length && s.counter.length === pay.pieces.length) {
        later(() => {
          set((x) => ({ counter: [...x.counter, ...pay.lateCoins], lateNotice: true }))
          say('late_coins')
        }, 800)
      }
      if (tendered === due && !pay?.lateCoins.length) {
        award(true, 10)
        return bye()
      }
      set({ cam: 'drawer', tray: [], step: 'change' })
    },

    enterSplitCard: (v) => {
      const s = get()
      const rest = total() - s.tendered
      if (v !== rest) {
        sfx.error()
        award(false, 10)
        mistake('entry', `На карту ввела ${formatEuro(v)}, а остаток ${formatEuro(rest)}`)
        return set({ warn: `Остаток: ${formatEuro(total())} − ${formatEuro(s.tendered)} наличными. Посчитай ещё раз.` })
      }
      award(true, 10)
      runTerminal(rest)
    },

    takeFromDrawer: (d) => {
      const s = get()
      if (!s.drawerOpen || s.emptyDenoms.includes(d) || s.changeOk) return
      d >= 500 ? sfx.key() : sfx.coin()
      set((x) => ({ tray: [...x.tray, d] }))
    },
    returnFromTray: (i) => set((x) => ({ tray: x.tray.filter((_, j) => j !== i) })),
    clearTray: () => set({ tray: [] }),

    giveTray: () => {
      const s = get()
      const given = sum(s.tray)
      if (s.step === 'exchange') {
        if (given === 5000 && !s.tray.includes(5000)) {
          sfx.ok()
          award(true, 20)
          set({ feedback: { kind: 'ok', text: `Размен верный: ${describePieces(s.tray)}` }, tray: [] })
          return later(() => bye('danke_schoen'), 900)
        }
        sfx.error()
        if (!hasEvent('exchangeWrong')) {
          markEvent('exchangeWrong')
          award(false, 20)
          mistake('wish', `Размен 50 €: дала ${formatEuro(given)}${s.tray.includes(5000) ? ' (и вернула ту же купюру 50 €)' : ''}`)
        }
        return set({ feedback: { kind: 'fail', text: s.tray.includes(5000) ? 'Это та же пятидесятка — нужно помельче (20, 10, 5…).' : `В руке ${formatEuro(given)}, а нужно ровно 50,00 €.` } })
      }
      if (s.step === 'cashbackGive') {
        if (given === s.cashback) {
          sfx.ok()
          award(true, 10)
          return bye('danke_schoen')
        }
        sfx.error()
        if (!s.score.changeAttempted) {
          s.score.changeAttempted = true
          s.score.cashDiff += s.cashback - given
          mistake('change', `Выдача наличных: нужно ${formatEuro(s.cashback)}, дала ${formatEuro(given)}`)
        }
        return set({ feedback: { kind: 'fail', text: `Покупатель снимает ${formatEuro(s.cashback)}, а у тебя в руке ${formatEuro(given)}.` } })
      }
      const expected = sum(s.counter) - total()
      if (s.trick.kind === 'wantsCoins' && s.tray.some((d) => d >= 500)) {
        sfx.error()
        if (!hasEvent('wishCoins')) {
          markEvent('wishCoins')
          mistake('wish', 'Покупатель просил сдачу только монетами')
        }
        return set({ feedback: { kind: 'fail', text: 'Покупатель просил сдачу только монетами («nur in Münzen») — без купюр.' } })
      }
      if (given === expected) {
        sfx.ok()
        const denoms = s.trick.kind === 'wantsCoins' ? get().available().filter((d) => d < 500) : get().available()
        const opt = bestChange(expected, denoms) ?? optimalChange(expected)
        if (!s.score.changeAttempted) award(true, 20)
        s.score.changeAttempted = true
        const tooMany = s.tray.length > opt.length
        if (tooMany && s.level >= 2) mistake('notOptimal', `Сдача ${formatEuro(expected)}: дала ${s.tray.length} шт., можно ${opt.length} (${describePieces(opt)})`)
        set({
          changeOk: true, lastGiven: s.tray, tray: [],
          feedback: tooMany ? { kind: 'close', text: `Сумма верная! Удобнее так: ${describePieces(opt)}.` } : { kind: 'ok', text: `Верно: ${formatEuro(expected)}` },
        })
        const complain = s.trick.kind === 'complaint' || (!s.forced && s.level >= 2 && chance(s.rng, 0.1))
        later(() => {
          set({ cam: 'counter', drawerOpen: false })
          if (complain) go('complaint', 'complaint')
          else bye()
        }, 1300)
        return
      }
      sfx.error()
      if (!s.score.changeAttempted) {
        s.score.changeAttempted = true
        s.score.cashDiff += expected - given
        award(false, 20)
        mistake('change', `Сдача: нужно ${formatEuro(expected)}, дала ${formatEuro(given)}`)
      }
      set({
        feedback: { kind: 'fail', text: `В руке ${formatEuro(given)}, а нужно ${formatEuro(expected)} (${formatEuro(sum(s.counter))} − ${formatEuro(total())}). ${given > expected ? 'Это больше — в кассе будет недостача.' : 'Это меньше — покупатель заметит.'} Собери ещё раз.` },
      })
    },

    openAskCoins: () => set({ step: 'askCoins', cam: 'counter', warn: null, feedback: null }),
    backToDrawer: () => set({ step: 'change', cam: 'drawer', warn: null }),
    askCoins: (v) => {
      const s = get()
      const ch = sum(s.counter) - total()
      if (v < 1 || v > 99) {
        sfx.error()
        return set({ warn: 'Проси только мелочь: от 1 до 99 центов.' })
      }
      if (!bestChange(ch + v, get().available())) {
        sfx.error()
        return set({ warn: `С ${v} ct сдача будет ${formatEuro(ch + v)} — её тоже не собрать без ${s.emptyDenoms.map((d) => `${d} ct`).join('/')}. Подумай ещё.` })
      }
      award(true, 10)
      set({ askCents: v, warn: null, step: 'change', cam: 'drawer', drawerOpen: true, feedback: { kind: 'info', text: `Ты попросила ${v} ct. Сдача теперь ${formatEuro(ch + v)}.` } })
      say('ask_coins_ok')
      later(() => {
        sfx.coin()
        set((x) => ({ counter: [...x.counter, ...optimalChange(v, COINS)], tendered: x.tendered + v, entered: x.tendered + v }))
      }, 900)
    },

    complaintDecide: (customerRight) => {
      // жалоба всегда после ВЕРНОЙ сдачи: покупатель ошибается
      const s = get()
      if (customerRight) {
        award(false, 15)
        mistake('complaint', `Сдача ${formatEuro(sum(s.lastGiven))} была верной — доплачивать не нужно (касса бы не сошлась)`)
        set({ feedback: { kind: 'fail', text: `Нет! Ты отдала ${describePieces(s.lastGiven)} = ${formatEuro(sum(s.lastGiven))}, а нужно было ${formatEuro(sum(s.counter))} − ${formatEuro(total())} = ${formatEuro(sum(s.counter) - total())}. Сдача была верной.` } })
      } else {
        award(true, 15)
        set({ feedback: { kind: 'ok', text: 'Правильно: ты спокойно пересчитала — сдача верная.' } })
      }
      later(() => bye('complaint_sorry'), 2200)
    },

    setCam: (cam) => set({ cam }),
  }
})

/** Ожидаемая сдача сейчас. */
export const expectedChange = () => {
  const s = useCheckout.getState()
  return sum(s.counter) - s.amountDue()
}
