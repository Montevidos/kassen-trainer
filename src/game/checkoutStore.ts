// Логика обслуживания покупателя на кассе. Общий стор для 3D-сцены и HUD.
import { create } from 'zustand'
import { ageOn, generateCustomer, type BasketItem, type Customer, type ForcedScenario } from '../engine/customer'
import {
  bestChange, COINS, describePieces, DRAWER_DENOMS, formatEuro, generateCashPayment, optimalChange,
  seededRng, sum, type CashPayment, type Rng,
} from '../engine/money'
import { euroToGerman } from '../engine/germanNumbers'
import { TUETE, type Product } from '../data/products'
import { CUSTOMER_VOICE, COLLEAGUE_VOICE, customerClipId, type VoiceId } from '../data/voiceLines'
import { addMistake, addShift, MISTAKE_RU, type MistakeKind } from '../store/progress'
import { getSettings } from '../store/storage'
import type { RegLine } from '../components/Register'
import { sfx } from '../speech/sfx'

export type Step =
  | 'arrive' | 'greet' | 'payback' | 'paybackReply' | 'scan' | 'wo' | 'faster'
  | 'ageAsk' | 'ageDecide' | 'ageRefuse' | 'storno' | 'stornoSay'
  | 'total' | 'payMethod' | 'forgot' | 'cashbackAsk' | 'cashbackEnter'
  | 'card' | 'terminal' | 'declined' | 'cashbackGive'
  | 'cash' | 'change' | 'askCoins' | 'askCoinsSay' | 'changeSay' | 'passt'
  | 'bon' | 'bonReply' | 'bye' | 'leave' | 'summary'

export type TaskResult = 'ok' | 'close' | 'fail'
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

const PFANDBON = (cents: number): Product => ({ id: 'pfandbon', emoji: '🧾', de: 'Pfandbon', ru: 'Чек за тару', price: -cents, cat: 'sonst' })

interface State {
  // смена
  level: 1 | 2 | 3
  forced?: ForcedScenario
  total: number
  idx: number
  results: CustomerResult[]
  rng: Rng
  token: number
  // покупатель
  customer: Customer | null
  phase: 'away' | 'walking' | 'here' | 'leaving'
  step: Step
  said: Said | null
  saidSeq: number
  hand: Hand
  cam: CamView
  // касса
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
  counter: number[]
  entered: number | null
  noteChecked: boolean
  changeOk: boolean
  lateNotice: boolean
  terminalMsg: string
  emptyDenoms: number[]
  askCents: number
  tray: number[]
  drawerOpen: boolean
  startedAt: number
  score: { points: number; max: number; mistakes: CustomerResult['mistakes']; cashDiff: number; changeAttempted: boolean }
}

interface Actions {
  startShift: (opts: { forced?: ForcedScenario; count?: number }) => void
  nextCustomer: () => void
  taskDone: (r: TaskResult) => void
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
  takeFromDrawer: (d: number) => void
  returnFromTray: (i: number) => void
  clearTray: () => void
  giveTray: () => void
  openAskCoins: () => void
  backToDrawer: () => void
  askCoins: (v: number) => void
  handBon: (give: boolean) => void
  setCam: (c: CamView) => void
  available: () => number[]
  amountDue: () => number
  counterSum: () => number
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
  const award = (r: TaskResult | boolean, pts = 10) => {
    const sc = get().score
    sc.max += pts
    if (r === true || r === 'ok') sc.points += pts
    else if (r === 'close') sc.points += Math.round(pts / 2)
  }
  const total = () => get().lines.filter((l) => !l.voided).reduce((a, l) => a + l.price, 0)
  const markEvent = (k: string) => set((s) => ({ events: [...s.events, k] }))
  const hasEvent = (k: string) => get().events.includes(k)

  const addLinesFor = (it: BasketItem, units: number, note?: string) => {
    const pr = it.product
    const unitPrice = pr.perKg ? Math.round((pr.price * (it.weightG ?? 1000)) / 1000) : pr.price
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const newLines: RegLine[] = [{
      id: `${it.uid}-${stamp}`, label: pr.id === 'pfandbon' ? 'Leergutbon' : pr.de, qty: units, price: unitPrice * units,
      kind: pr.id === 'pfandbon' ? 'pfandbon' : 'item', itemUid: it.uid, note,
    }]
    if (pr.pfand) newLines.push({ id: `${it.uid}-pf-${stamp}`, label: `Pfand ${formatEuro(pr.pfand, false)}`, qty: units, price: pr.pfand * units, kind: 'pfand', itemUid: it.uid })
    // анимация: товар едет к сканеру, бип, в зону упаковки
    set({ scanningUid: it.uid })
    later(() => {
      sfx.beep()
      set((s) => {
        const rest = s.belt.flatMap((r) => (r.uid !== it.uid ? [r] : r.qty - units > 0 ? [{ ...r, qty: r.qty - units }] : []))
        const prevBag = s.bagged.find((b) => b.uid === it.uid)
        const bagged = prevBag ? s.bagged.map((b) => (b.uid === it.uid ? { ...b, qty: b.qty + units } : b)) : [...s.bagged, { ...it, qty: units }]
        return { lines: [...s.lines, ...newLines], belt: rest, bagged, scanningUid: null, mult: 1 }
      })
      checkScanEvents()
    }, 380)
  }

  const checkScanEvents = () => {
    const s = get()
    const c = s.customer
    if (!c || s.step !== 'scan') return
    const n = s.lines.filter((l) => l.kind === 'item' && !l.voided).length
    if (c.event === 'wo' && n >= 1 && !hasEvent('wo')) {
      markEvent('wo')
      later(() => go('wo', c.askItem!.voice), 500)
    } else if (c.event === 'faster' && n >= Math.ceil(c.items.length / 2) && !hasEvent('faster')) {
      markEvent('faster')
      later(() => go('faster', 'faster'), 400)
    } else if (c.stornoUid && !s.stornoDone && !hasEvent('storno')) {
      const scanned = s.lines.some((l) => l.itemUid === c.stornoUid && !l.voided)
      if (scanned && (n >= 3 || s.belt.length === 0)) {
        markEvent('storno')
        later(() => go('storno', 'storno'), 500)
      }
    }
  }

  const scanIntro = () => {
    const c = get().customer!
    return c.pfandbon && c.wantsTuete ? 'intro_pfand_tuete' : c.pfandbon ? 'intro_pfand' : c.wantsTuete ? 'intro_tuete' : 'intro_all'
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
    const big = pay.pieces.find((d) => d >= 5000 && pay.style === 'bigNote')
    const line = pay.style === 'exact' ? 'cash_exact' : pay.style === 'roundCoins' ? 'cash_round' : pay.style === 'noteAndCoins' ? 'cash_fiver'
      : pay.style === 'bigNote' ? (big === 20000 ? 'cash_big_200' : big === 10000 ? 'cash_big_100' : 'cash_big_50') : 'pay_bar'
    set({ payment: pay, counter: [], entered: null, noteChecked: false, emptyDenoms: empty, hand: 'money', lateNotice: false })
    go('cash', line)
    // деньги ложатся на стол
    later(() => set({ counter: pay.pieces, hand: null }), 900)
    if (pay.lateCoins.length) {
      later(() => {
        const st = get()
        if (st.step === 'cash' && st.counter.length === pay.pieces.length) {
          set((x) => ({ counter: [...x.counter, ...pay.lateCoins] }))
          say('late_coins')
        }
      }, 3600)
    }
  }

  const runTerminal = () => {
    const c = get().customer!
    set({ hand: c.payback === 'app' ? 'phone' : 'card', terminalMsg: 'Bitte Karte vorhalten…' })
    go('terminal', c.payback === 'app' ? 'pay_phone' : 'so_bitte')
    later(() => set({ terminalMsg: 'Verbindung wird aufgebaut…' }), 1100)
    later(() => {
      if (c.cardDeclined && !hasEvent('declined')) {
        markEvent('declined')
        sfx.error()
        set({ terminalMsg: '❌ Zahlung abgelehnt', hand: null })
        later(() => go('declined', 'declined_what'), 1000)
      } else {
        sfx.ok()
        set({ terminalMsg: '✅ Zahlung erfolgt', hand: null })
        later(() => {
          if (get().cashback) {
            set({ drawerOpen: true, cam: 'drawer', tray: [] })
            sfx.drawer()
            go('cashbackGive', 'cashback_give')
          } else go('bon', 'danke')
        }, 1000)
      }
    }, 2600)
  }

  const finishCustomer = () => {
    const s = get()
    const r: CustomerResult = { points: s.score.points, maxPoints: s.score.max, mistakes: s.score.mistakes, cashDiff: s.score.cashDiff, seconds: Math.round((Date.now() - s.startedAt) / 1000) }
    const results = [...s.results, r]
    set({ results, phase: 'leaving', step: 'leave', hand: null, cam: 'counter', drawerOpen: false })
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

  return {
    level: 1, total: 4, idx: 0, results: [], rng: seededRng(1), token: 0,
    customer: null, phase: 'away', step: 'arrive', said: null, saidSeq: 0, hand: null, cam: 'counter',
    lines: [], belt: [], bagged: [], scanningUid: null, mult: 1, pluFor: null, pendingAge: null, ageState: 'unchecked',
    stornoDone: false, events: [], warn: null, feedback: null, cashback: 0, payment: null, counter: [], entered: null,
    noteChecked: false, changeOk: false, lateNotice: false, terminalMsg: '', emptyDenoms: [], askCents: 0, tray: [],
    drawerOpen: false, startedAt: Date.now(),
    score: { points: 0, max: 0, mistakes: [], cashDiff: 0, changeAttempted: false },

    available: () => DRAWER_DENOMS.filter((d) => !get().emptyDenoms.includes(d)),
    amountDue: () => total(),
    counterSum: () => sum(get().counter),

    startShift: ({ forced, count }) => {
      const level = getSettings().level
      const n = count ?? (level === 1 ? 4 : level === 2 ? 6 : 8)
      set({ level, forced, total: n, idx: 0, results: [], rng: seededRng(Date.now() % 1e9) })
      get().nextCustomer()
    },

    nextCustomer: () => {
      const s = get()
      const lvl = s.forced === 'ageMinor' || s.forced === 'age' ? (Math.max(2, s.level) as 2 | 3) : s.level
      const c = generateCustomer(s.idx + 1, lvl, s.rng, s.forced)
      const belt = [...c.items]
      if (c.pfandbon) belt.push({ uid: 'pfandbon', product: PFANDBON(c.pfandbon), qty: 1 })
      set({
        token: s.token + 1, customer: c, phase: 'walking', step: 'arrive', said: null, hand: null, cam: 'counter',
        lines: [], belt, bagged: [], scanningUid: null, mult: 1, pluFor: null, pendingAge: null, ageState: 'unchecked',
        stornoDone: false, events: [], warn: null, feedback: null, cashback: 0, payment: null, counter: [], entered: null,
        noteChecked: false, changeOk: false, lateNotice: false, terminalMsg: '', emptyDenoms: [], askCents: 0, tray: [],
        drawerOpen: false, startedAt: Date.now(), score: { points: 0, max: 0, mistakes: [], cashDiff: 0, changeAttempted: false },
      })
      later(() => {
        set({ phase: 'here' })
        go('greet', c.persona.greeting)
      }, 2200)
    },

    taskDone: (r) => {
      const s = get()
      const c = s.customer
      if (!c) return
      award(r)
      switch (s.step) {
        case 'greet': return go('payback')
        case 'payback': {
          set({ hand: c.payback ? (c.payback === 'app' ? 'phone' : 'payback') : null })
          go('paybackReply', c.payback === 'card' ? 'payback_card' : c.payback === 'app' ? 'payback_app' : 'payback_no')
          if (!c.payback) later(() => go('scan', scanIntro()), 1800)
          return
        }
        case 'wo': return go('scan', 'wo_danke')
        case 'faster': return go('scan', 'na_gut')
        case 'ageAsk': {
          set({ hand: 'id', cam: 'customer' })
          return go('ageDecide', 'age_show')
        }
        case 'ageRefuse': {
          set((x) => ({
            belt: x.belt.filter((b) => !b.product.age),
            lines: x.lines.map((l) => (c.items.find((i) => i.uid === l.itemUid)?.product.age ? { ...l, voided: true } : l)),
            pendingAge: null,
          }))
          return go('scan', 'na_gut')
        }
        case 'stornoSay': {
          set({ hand: null })
          later(() => {
            sfx.beep()
            set((x) => ({ lines: x.lines.map((l) => (l.itemUid === c.stornoUid ? { ...l, voided: true } : l)), stornoDone: true,
              bagged: x.bagged.filter((b) => b.uid !== c.stornoUid) }))
            sayColleague('storno_done')
            set({ step: 'scan' })
          }, 600)
          return
        }
        case 'total': return go('payMethod')
        case 'payMethod': {
          if (c.event === 'forgot' && !hasEvent('forgot')) {
            markEvent('forgot')
            return go('forgot', 'forgot')
          }
          if (c.pay === 'card') {
            if (c.cashback) return go('cashbackAsk', c.cashback >= 10000 ? 'cashback_100' : c.cashback >= 5000 ? 'cashback_50' : 'cashback_20')
            return go('card', 'pay_card')
          }
          return startCash()
        }
        case 'forgot': return go('card', 'forgot_phone')
        case 'cashbackAsk': return go('cashbackEnter')
        case 'card': return runTerminal()
        case 'declined': {
          if (s.cashback) set((x) => ({ lines: x.lines.filter((l) => l.kind !== 'cashback'), cashback: 0 }))
          say('declined_cash')
          return later(startCash, 1600)
        }
        case 'askCoinsSay': {
          const coins = optimalChange(s.askCents, COINS)
          sfx.coin()
          set((x) => ({ counter: [...x.counter, ...coins], entered: sum(x.counter) + s.askCents, cam: 'drawer', drawerOpen: true }))
          return go('change', 'ask_coins_ok')
        }
        case 'changeSay': {
          set({ cam: 'counter', drawerOpen: false })
          return go('bon', 'danke')
        }
        case 'passt': {
          set({ drawerOpen: false })
          return go('bon', 'gerne')
        }
        case 'bon': return go('bonReply', c.wantsBon ? 'bon_yes' : 'bon_no')
        case 'bye': {
          say('bye')
          return later(finishCustomer, 1800)
        }
      }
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
        set({ pendingAge: it })
        return go('ageAsk')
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
      if (total() <= 0) {
        // покупать нечего (всё отменено) — просто прощаемся
        set({ feedback: { kind: 'info', text: 'Покупать нечего — покупатель уходит без покупок.' } })
        return go('bye', 'na_gut')
      }
      go('total', 'was_macht')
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
          set({ ageState: 'refused' })
          go('ageRefuse', 'age_refused')
        }
      }, 1800)
    },

    stornoPick: (lineId) => {
      const s = get()
      const l = s.lines.find((x) => x.id === lineId)
      if (!l) return
      if (l.itemUid === s.customer!.stornoUid) {
        set({ step: 'stornoSay', warn: null })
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
      sfx.beep()
      set((x) => ({ cashback: v, lines: [...x.lines, { id: 'cb', label: 'Bargeldauszahlung', qty: 1, price: v, kind: 'cashback' }] }))
      go('card', 'danke')
    },

    checkNote: () => {
      sfx.ok()
      set({ noteChecked: true, warn: null })
    },

    enterGiven: (v) => {
      const s = get()
      const counterSum = sum(s.counter)
      const bigNote = s.counter.some((d) => d >= 10000)
      if (!s.counter.length) return set({ warn: 'Подожди, покупатель ещё не положил деньги.' })
      if (bigNote && !s.noteChecked && s.level >= 2) {
        mistake('falsche', 'Не проверила крупную купюру (100 € и больше нужно проверять)')
        sfx.error()
        return set({ warn: 'Крупную купюру нужно сначала проверить (кнопка 🔍).' })
      }
      if (v !== counterSum) {
        sfx.error()
        mistake('entry', `Ввела ${formatEuro(v)}, а покупатель дал ${formatEuro(counterSum)}`)
        award(false, 5)
        return set({ warn: `Покупатель дал ${formatEuro(counterSum)} — посмотри на деньги на столе и введи ещё раз.` })
      }
      award(true, 5)
      sfx.drawer()
      set({ entered: v, drawerOpen: true })
      const pay = s.payment
      if (pay?.lateCoins.length && s.counter.length === pay.pieces.length) {
        later(() => {
          set((x) => ({ counter: [...x.counter, ...pay.lateCoins], lateNotice: true }))
          say('late_coins')
        }, 800)
      }
      if (v === total() && !pay?.lateCoins.length) return go('passt')
      set({ cam: 'drawer', tray: [] })
      go('change')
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
      if (s.step === 'cashbackGive') {
        if (given === s.cashback) {
          sfx.ok()
          award(true, 10)
          set({ drawerOpen: false, cam: 'counter', tray: [] })
          return go('bon', 'danke_schoen')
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
      if (given === expected) {
        sfx.ok()
        const opt = bestChange(expected, get().available()) ?? optimalChange(expected)
        if (!s.score.changeAttempted) award(true, 20)
        s.score.changeAttempted = true
        const tooMany = s.tray.length > opt.length
        if (tooMany && s.level >= 2) mistake('notOptimal', `Сдача ${formatEuro(expected)}: дала ${s.tray.length} шт., можно ${opt.length} (${describePieces(opt)})`)
        set({
          changeOk: true, tray: [],
          feedback: tooMany ? { kind: 'close', text: `Сумма верная! Удобнее так: ${describePieces(opt)}.` } : { kind: 'ok', text: `Верно: ${formatEuro(expected)}` },
        })
        later(() => set({ cam: 'counter', drawerOpen: false, step: 'changeSay', feedback: null }), 1300)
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
      set({ askCents: v, step: 'askCoinsSay', warn: null })
    },

    handBon: (give) => {
      if (give) sfx.beep()
      go('bye')
    },

    setCam: (cam) => set({ cam }),
  }
})

/** Ожидаемая сдача сейчас. */
export const expectedChange = () => {
  const s = useCheckout.getState()
  return sum(s.counter) - s.amountDue()
}
