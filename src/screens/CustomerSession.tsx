import { useEffect, useMemo, useRef, useState } from 'react'
import { ageOn, type BasketItem, type Customer } from '../engine/customer'
import { bestChange, COINS, describePieces, DRAWER_DENOMS, formatEuro, generateCashPayment, optimalChange, smallestAsk, sum, type CashPayment, type Rng } from '../engine/money'
import { euroToGerman, intToGerman } from '../engine/germanNumbers'
import { AISLE_NAMES, PLU_LIST, TUETE, type Product } from '../data/products'
import { CASHIER } from '../data/phrases'
import { CustomerBubble } from '../components/CustomerBubble'
import { MicTask, type TaskResult } from '../components/MicTask'
import { RegisterDisplay, linesTotal, type RegLine } from '../components/Register'
import { Conveyor } from '../components/Conveyor'
import { Keypad } from '../components/Keypad'
import { CashDrawer } from '../components/CashDrawer'
import { MoneyRow } from '../components/Money'
import { IdCard } from '../components/IdCard'
import { Btn, Feedback } from '../components/ui'
import { addMistake, type MistakeKind, MISTAKE_RU } from '../store/progress'
import { getSettings } from '../store/storage'
import { sfx } from '../speech/sfx'
import type { ForcedScenario } from '../engine/customer'

export interface CustomerResult {
  points: number
  maxPoints: number
  mistakes: { kind: MistakeKind; text: string }[]
  cashDiff: number
  seconds: number
}

type Step =
  | 'greet' | 'payback' | 'paybackReply' | 'scan' | 'wo' | 'faster'
  | 'ageAsk' | 'ageDecide' | 'ageRefuse' | 'storno' | 'stornoSay'
  | 'total' | 'payMethod' | 'forgot' | 'cashbackAsk' | 'cashbackEnter'
  | 'card' | 'terminal' | 'declined' | 'cashbackGive'
  | 'cash' | 'change' | 'askCoins' | 'askCoinsSay' | 'changeSay' | 'passt' | 'bon' | 'bonReply' | 'bye' | 'done'

interface Line { de: string; ru: string }

const ruCents = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'цент' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'цента' : 'центов'}`

const PFANDBON_PRODUCT = (cents: number): Product => ({ id: 'pfandbon', emoji: '🧾', de: 'Pfandbon', ru: 'Чек за тару', price: -cents, cat: 'sonst' })

function cashLine(p: CashPayment, given: number): Line {
  const words = euroToGerman(given)
  switch (p.style) {
    case 'exact': return { de: `Moment, ich hab’s passend. ${words}.`, ru: `Минутку, у меня без сдачи. ${formatEuro(given)}.` }
    case 'roundCoins': return { de: `Bar. Ich gebe Ihnen ${words}.`, ru: `Даю вам ${formatEuro(given)} (чтобы сдача была круглой).` }
    case 'noteAndCoins': return { de: `Ich gebe Ihnen ${words}, dann bekomme ich einen Fünfer zurück.`, ru: `Даю ${formatEuro(given)}, чтобы получить сдачу пятёркой.` }
    case 'bigNote': return { de: `Bar, aber ich hab leider nur einen ${given >= 20000 ? 'Zweihunderter' : given >= 10000 ? 'Hunderter' : 'Fünfziger'}.`, ru: `У меня, к сожалению, только ${formatEuro(given)}.` }
    default: return { de: `Bar, bitte. Hier, ${words}.`, ru: `Наличными. Вот, ${formatEuro(given)}.` }
  }
}

export function CustomerSession({ customer, level, rng, forced, onFinish }: {
  customer: Customer
  level: 1 | 2 | 3
  rng: Rng
  forced?: ForcedScenario
  onFinish: (r: CustomerResult) => void
}) {
  const settings = getSettings()
  const p = customer.persona
  const hintOpen = level === 1
  const startedAt = useRef(Date.now())

  const [step, setStep] = useState<Step>('greet')
  const [line, setLine] = useState<Line>({ de: p.greeting, ru: 'Здравствуйте!' })
  const [lines, setLines] = useState<RegLine[]>([])
  const [remaining, setRemaining] = useState<BasketItem[]>(() => {
    const items = [...customer.items]
    if (customer.pfandbon) items.push({ uid: 'pfandbon', product: PFANDBON_PRODUCT(customer.pfandbon), qty: 1 })
    return items
  })
  const [mult, setMult] = useState(1)
  const [pluFor, setPluFor] = useState<BasketItem | null>(null)
  const [pendingAge, setPendingAge] = useState<BasketItem | null>(null)
  const [ageState, setAgeState] = useState<'unchecked' | 'ok' | 'refused'>('unchecked')
  const [stornoDone, setStornoDone] = useState(false)
  const [eventsDone, setEventsDone] = useState<Set<string>>(new Set())
  const [warn, setWarn] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'close' | 'fail' | 'info'; text: string } | null>(null)
  const [cashback, setCashback] = useState(0)
  const [payment, setPayment] = useState<CashPayment | null>(null)
  const [counter, setCounter] = useState<number[]>([])
  const [entered, setEntered] = useState<number | null>(null)
  const [noteChecked, setNoteChecked] = useState(false)
  const [changeOk, setChangeOk] = useState(false)
  const [lateNotice, setLateNotice] = useState(false)
  const [terminalMsg, setTerminalMsg] = useState('')
  const [emptyDenoms, setEmptyDenoms] = useState<number[]>([])
  const [askCents, setAskCents] = useState(0)
  const available = DRAWER_DENOMS.filter((d) => !emptyDenoms.includes(d))

  const score = useRef({ points: 0, max: 0, mistakes: [] as CustomerResult['mistakes'], cashDiff: 0, changeAttempted: false })
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))

  const mistake = (kind: MistakeKind, text?: string) => {
    addMistake(kind)
    score.current.mistakes.push({ kind, text: text ?? MISTAKE_RU[kind] })
  }
  const award = (r: TaskResult | boolean, pts = 10) => {
    score.current.max += pts
    if (r === true || r === 'ok') score.current.points += pts
    else if (r === 'close') score.current.points += Math.round(pts / 2)
  }
  const go = (s: Step, l?: Line) => {
    if (l) setLine(l)
    setFeedback(null)
    setWarn(null)
    setStep(s)
  }

  const total = linesTotal(lines)
  const scannedItems = lines.filter((l) => l.kind === 'item' && !l.voided)
  const youngLooking = customer.birth ? ageOn(customer.birth) < 26 : false

  // ---------- Пробивание ----------
  const addLinesFor = (it: BasketItem, units: number, note?: string) => {
    const pr = it.product
    const unitPrice = pr.perKg ? Math.round((pr.price * (it.weightG ?? 1000)) / 1000) : pr.price
    const newLines: RegLine[] = [{
      id: `${it.uid}-${Date.now()}-${Math.random()}`,
      label: pr.id === 'pfandbon' ? 'Leergutbon' : pr.de,
      qty: units,
      price: unitPrice * units,
      kind: pr.id === 'pfandbon' ? 'pfandbon' : 'item',
      itemUid: it.uid,
      note,
    }]
    if (pr.pfand) newLines.push({ id: `${it.uid}-pf-${Date.now()}`, label: `Pfand ${formatEuro(pr.pfand, false)}`, qty: units, price: pr.pfand * units, kind: 'pfand', itemUid: it.uid })
    sfx.beep()
    setLines((ls) => [...ls, ...newLines])
    setRemaining((rs) => rs.flatMap((r) => (r.uid !== it.uid ? [r] : r.qty - units > 0 ? [{ ...r, qty: r.qty - units }] : [])))
    setMult(1)
  }

  const scan = (it: BasketItem) => {
    if (it.product.age && youngLooking && ageState === 'unchecked') {
      setPendingAge(it)
      go('ageAsk', { de: line.de, ru: line.ru })
      return
    }
    if (it.product.plu) {
      setPluFor(it)
      return
    }
    addLinesFor(it, Math.min(mult, it.qty))
  }

  const onPlu = (code: number) => {
    if (!pluFor) return
    if (code !== pluFor.product.plu) {
      sfx.error()
      mistake('plu', `Неверный PLU для «${pluFor.product.de}»: ввела ${code || '—'}, нужно ${pluFor.product.plu}`)
      setWarn(`Код ${code || '—'} не подходит. «${pluFor.product.de}» = ${pluFor.product.plu}.`)
      return
    }
    const it = pluFor
    setPluFor(null)
    setWarn(null)
    addLinesFor(it, it.product.perKg ? 1 : Math.min(mult, it.qty), it.weightG ? `${(it.weightG / 1000).toLocaleString('de-DE', { minimumFractionDigits: 3 })} kg` : undefined)
  }

  // события во время пробивания
  useEffect(() => {
    if (step !== 'scan') return
    const n = scannedItems.length
    const done = (k: string) => eventsDone.has(k)
    const mark = (k: string) => setEventsDone((s) => new Set(s).add(k))
    if (customer.event === 'wo' && n >= 1 && !done('wo')) {
      mark('wo')
      later(() => go('wo', { de: `Ach, sagen Sie mal — wo finde ich ${customer.askItem!.de}?`, ru: `Скажите, а где найти ${customer.askItem!.ru}?` }), 400)
    } else if (customer.event === 'faster' && n >= Math.ceil(customer.items.length / 2) && !done('faster')) {
      mark('faster')
      later(() => go('faster', { de: 'Geht’s vielleicht ein bisschen schneller? Ich hab’s eilig.', ru: 'Можно побыстрее? Я тороплюсь.' }), 300)
    } else if (customer.stornoUid && !stornoDone && !done('storno')) {
      const scannedStorno = scannedItems.some((l) => l.itemUid === customer.stornoUid)
      if (scannedStorno && (n >= 3 || remaining.length === 0)) {
        mark('storno')
        const it = customer.items.find((i) => i.uid === customer.stornoUid)!
        later(() => go('storno', { de: `Ach, ${it.product.de} – das nehme ich doch nicht. Tut mir leid!`, ru: `Ой, «${it.product.ru}» — это я всё-таки не возьму. Извините!` }), 400)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, lines.length, remaining.length])

  const pressSumme = () => {
    if (remaining.length) {
      sfx.error()
      setWarn('На ленте ещё есть товары — сначала пробей всё.')
      return
    }
    if (customer.wantsTuete && !lines.some((l) => l.kind === 'tuete' && !l.voided)) {
      sfx.error()
      if (!eventsDone.has('tueteWarn')) {
        setEventsDone((s) => new Set(s).add('tueteWarn'))
        mistake('missedTuete')
      }
      setWarn('Покупатель просил пакет («eine Tüte») — пробей его кнопкой 🛍️.')
      return
    }
    go('total', { de: 'Was macht das?', ru: 'Сколько с меня?' })
  }

  // ---------- Оплата ----------
  const startCash = () => {
    let pay = generateCashPayment(total, rng, level)
    if (forced === 'bigNote' || forced === 'coins') {
      const want = forced === 'bigNote' ? 'bigNote' : 'roundCoins'
      for (let i = 0; i < 60 && (pay.style !== want || (forced === 'coins' && !pay.lateCoins.length)); i++) pay = generateCashPayment(total, rng, 3)
    }
    if (customer.shortCoins) {
      // кончились мелкие монеты, нужные для этой сдачи
      const shortFor = (pieces: number[]) => {
        const ch = sum(pieces) - total
        if (ch <= 0) return []
        const coinsUsed = optimalChange(ch).filter((d) => d <= 20)
        if (!coinsUsed.length) return []
        // убираем мелкие монеты (от 1 ct вверх), пока сдачу нельзя собрать — не дальше 20 ct
        const min = Math.min(...coinsUsed)
        const empty: number[] = []
        for (const d of [1, 2, 5, 10, 20]) {
          empty.push(d)
          if (d >= min && !bestChange(ch, DRAWER_DENOMS.filter((x) => !empty.includes(x)))) return empty
        }
        return []
      }
      if (forced === 'shortCoins') {
        for (let i = 0; i < 60 && (pay.lateCoins.length || !shortFor(pay.pieces).length); i++) pay = generateCashPayment(total, rng, 1)
      }
      setEmptyDenoms(pay.lateCoins.length ? [] : shortFor(pay.pieces))
    }
    setPayment(pay)
    setCounter(pay.pieces)
    setEntered(null)
    setNoteChecked(false)
    go('cash', cashLine(pay, sum(pay.pieces)))
    if (pay.lateCoins.length) {
      later(() => {
        setCounter((c) => (c.length === pay.pieces.length ? [...c, ...pay.lateCoins] : c))
        setLine({ de: `Warten Sie, ich hab noch ${intToGerman(sum(pay.lateCoins))} Cent!`, ru: `Подождите, у меня есть ещё ${ruCents(sum(pay.lateCoins))}!` })
      }, 3200)
    }
  }

  const amountDue = total // включая выдачу наличных
  const counterSum = sum(counter)
  const bigNote = counter.some((d) => d >= 10000)
  const expectedChange = counterSum - amountDue

  const onEnterGiven = (v: number) => {
    if (bigNote && !noteChecked && level >= 2) {
      mistake('falsche', 'Не проверила крупную купюру (100 € и больше нужно проверять)')
      setWarn('Крупную купюру нужно сначала проверить (кнопка 🔍).')
      sfx.error()
      return
    }
    if (v !== counterSum) {
      sfx.error()
      mistake('entry', `Ввела ${formatEuro(v)}, а покупатель дал ${formatEuro(counterSum)}`)
      award(false, 5)
      setWarn(`Покупатель дал ${formatEuro(counterSum)} — проверь деньги на прилавке и введи ещё раз.`)
      return
    }
    award(true, 5)
    sfx.drawer()
    setEntered(v)
    if (payment?.lateCoins.length && counter.length === payment.pieces.length) {
      // покупатель докладывает монеты уже после ввода — касса посчитала без них
      timers.current.forEach(clearTimeout)
      later(() => {
        setCounter((c) => [...c, ...payment.lateCoins])
        setLine({ de: `Ach, warten Sie, ich hab noch ${intToGerman(sum(payment.lateCoins))} Cent!`, ru: `Ой, подождите, у меня есть ещё ${ruCents(sum(payment.lateCoins))}!` })
        setLateNotice(true)
      }, 700)
    }
    if (v === amountDue && !payment?.lateCoins.length) go('passt')
    else go('change')
  }

  const onGiveChange = (pieces: number[]) => {
    const given = sum(pieces)
    const expected = counterSum - amountDue
    if (given === expected) {
      sfx.ok()
      const opt = bestChange(expected, available) ?? optimalChange(expected)
      if (!score.current.changeAttempted) award(true, 20)
      score.current.changeAttempted = true
      setChangeOk(true)
      if (pieces.length > opt.length) {
        if (level >= 2) mistake('notOptimal', `Сдача ${formatEuro(expected)}: дала ${pieces.length} шт., можно ${opt.length} (${describePieces(opt)})`)
        setFeedback({ kind: 'close', text: `Сумма верная! Но удобнее так: ${describePieces(opt)} — меньше монет.` })
      } else setFeedback({ kind: 'ok', text: `Верно: ${formatEuro(expected)} — ${describePieces(pieces)}` })
      later(() => go('changeSay'), 1300)
    } else {
      sfx.error()
      if (!score.current.changeAttempted) {
        score.current.changeAttempted = true
        score.current.cashDiff += expected - given
        award(false, 20)
        mistake('change', `Сдача: нужно ${formatEuro(expected)}, дала ${formatEuro(given)}`)
      }
      setFeedback({
        kind: 'fail',
        text: `Ты собрала ${formatEuro(given)}, а нужно ${formatEuro(expected)} (${formatEuro(counterSum)} − ${formatEuro(amountDue)}). ${given > expected ? 'Это больше — в кассе будет недостача.' : 'Это меньше — покупатель заметит.'} Собери ещё раз.`,
      })
    }
  }

  const onGiveCashback = (pieces: number[]) => {
    const given = sum(pieces)
    if (given === cashback) {
      sfx.ok()
      award(true, 10)
      go('bon', { de: 'Danke schön!', ru: 'Большое спасибо!' })
    } else {
      sfx.error()
      if (!score.current.changeAttempted) {
        score.current.changeAttempted = true
        score.current.cashDiff += cashback - given
        mistake('change', `Выдача наличных: нужно ${formatEuro(cashback)}, дала ${formatEuro(given)}`)
      }
      setFeedback({ kind: 'fail', text: `Покупатель снимает ${formatEuro(cashback)}, а ты собрала ${formatEuro(given)}. Ещё раз.` })
    }
  }

  const runTerminal = () => {
    go('terminal', { de: customer.payback === 'app' ? 'Ich zahle mit dem Handy.' : 'So, bitte.', ru: customer.payback === 'app' ? 'Я оплачу телефоном.' : 'Вот, пожалуйста.' })
    setTerminalMsg('Bitte Karte vorhalten…')
    later(() => setTerminalMsg('Verbindung wird aufgebaut…'), 900)
    later(() => {
      if (customer.cardDeclined && !eventsDone.has('declined')) {
        setEventsDone((s) => new Set(s).add('declined'))
        sfx.error()
        setTerminalMsg('❌ Zahlung abgelehnt')
        later(() => go('declined', { de: 'Oh… Was ist passiert?', ru: 'Ой… что случилось?' }), 900)
      } else {
        sfx.ok()
        setTerminalMsg('✅ Zahlung erfolgt')
        later(() => (cashback ? go('cashbackGive', { de: `Und die ${euroToGerman(cashback)} bitte.`, ru: `И ${formatEuro(cashback)} наличными, пожалуйста.` }) : go('bon', { de: 'Danke!', ru: 'Спасибо!' })), 900)
      }
    }, 2200)
  }

  const finish = () => {
    onFinish({ points: score.current.points, maxPoints: score.current.max, mistakes: score.current.mistakes, cashDiff: score.current.cashDiff, seconds: Math.round((Date.now() - startedAt.current) / 1000) })
  }

  // ---------- Отрисовка ----------
  const footer = useMemo(() => {
    const f: { label: string; value: string; big?: boolean }[] = []
    if (entered !== null) {
      f.push({ label: 'BAR gegeben', value: formatEuro(entered) })
      const ch = entered - amountDue
      if (ch > 0 || step === 'change') f.push({ label: 'RÜCKGELD', value: settings.changeMode === 'mental' && !changeOk ? '??? (считай сама)' : formatEuro(Math.max(0, ch)), big: true })
    }
    return f
  }, [entered, amountDue, step, changeOk, settings.changeMode])

  const task = (id: keyof typeof CASHIER, onDone: (r: TaskResult) => void, extra?: { amount?: number; fill?: Record<string, string> }) => (
    <MicTask key={`${step}-${id}`} phrase={CASHIER[id]} hintOpen={hintOpen} amount={extra?.amount} fill={extra?.fill} onDone={(r) => { award(r); onDone(r) }} />
  )

  return (
    <div className="space-y-2.5">
      <RegisterDisplay lines={lines} footer={footer} compact={step === 'scan' || step === 'change' || step === 'cashbackGive'} />

      <CustomerBubble persona={p} de={line.de} ru={line.ru} />

      {warn && <Feedback kind="fail">{warn}</Feedback>}

      {step === 'greet' && task('greet', () => go('payback', { de: '…', ru: '(ждёт)' }))}

      {step === 'payback' && task('payback', () => {
        const reply: Line = customer.payback === 'card' ? { de: 'Ja, hier ist meine Karte.', ru: 'Да, вот моя карта.' }
          : customer.payback === 'app' ? { de: 'Ja, ich hab sie in der App.', ru: 'Да, она у меня в приложении.' }
          : { de: 'Nein, hab ich nicht.', ru: 'Нет, у меня нет.' }
        go('paybackReply', reply)
        if (!customer.payback) later(() => go('scan', scanIntro()), 1600)
      })}

      {step === 'paybackReply' && customer.payback && (
        <Btn className="w-full" variant="sun" onClick={() => {
          sfx.beep()
          setLines((ls) => [...ls, { id: 'payback', label: 'PAYBACK erfasst', qty: 1, price: 0, kind: 'payback' }])
          go('scan', scanIntro())
        }}>
          {customer.payback === 'card' ? '💳 Сканировать карту Payback' : '📱 Сканировать QR-код в приложении'}
        </Btn>
      )}

      {step === 'scan' && (
        <>
          {pluFor ? (
            <div className="space-y-2">
              <Feedback kind="info">
                <b>{pluFor.product.emoji} {pluFor.product.de}</b> — без штрихкода.
                {pluFor.weightG && <> На весах: <b className="font-mono">{(pluFor.weightG / 1000).toLocaleString('de-DE', { minimumFractionDigits: 3 })} kg</b>.</>}
                {' '}Введи PLU-код{level === 1 && <> (<b>{pluFor.product.plu}</b>)</>}.
              </Feedback>
              <details className="text-sm bg-white rounded-xl border border-stone-200 px-3 py-2" open={level <= 2}>
                <summary className="font-semibold">Шпаргалка PLU</summary>
                <div className="grid grid-cols-2 gap-x-3 mt-1">
                  {PLU_LIST.map((x) => <div key={x.id} className="flex justify-between"><span>{x.emoji} {x.de}</span><b className="font-mono">{x.plu}</b></div>)}
                </div>
              </details>
              <Keypad label="PLU" mode="int" confirm="Ввести код" onConfirm={onPlu} />
              <Btn variant="ghost" className="w-full" onClick={() => { setPluFor(null); setWarn(null) }}>Отмена</Btn>
            </div>
          ) : (
            <>
              {customer.wantsTuete && !lines.some((l) => l.kind === 'tuete') && !line.de.includes('Tüte') && (
                <div className="text-xs bg-sun/40 rounded-lg px-2.5 py-1.5">🛍️ Покупатель просил пакет («eine Tüte»)</div>
              )}
              <Conveyor items={remaining} onTap={scan} />
              <div className="grid grid-cols-4 gap-1.5">
                <button onClick={() => { sfx.beep(); setLines((ls) => [...ls, { id: `t${Date.now()}`, label: TUETE.de, qty: 1, price: TUETE.price, kind: 'tuete' }]) }}
                  className="rounded-xl bg-white border border-stone-300 py-2 text-sm font-semibold active:bg-stone-100">🛍️ Tüte</button>
                <button onClick={() => setMult((m) => (m >= 6 ? 1 : m + 1))}
                  className={`rounded-xl border py-2 text-sm font-semibold ${mult > 1 ? 'bg-sun border-amber-400' : 'bg-white border-stone-300'}`}>× {mult}</button>
                <button onClick={pressSumme} className="col-span-2 rounded-xl bg-emerald-600 text-white py-2 font-bold active:bg-emerald-700">SUMME</button>
              </div>
              <p className="text-[11px] text-stone-500">«× N» — пробить сразу N одинаковых штук (например, 6 бутылок воды).</p>
            </>
          )}
        </>
      )}

      {step === 'wo' && customer.askItem && (
        <>
          {customer.askItem.aisle !== null && <Feedback kind="info">План магазина: «{customer.askItem.de}» — {AISLE_NAMES[customer.askItem.aisle]}.</Feedback>}
          {customer.askItem.aisle === null && <Feedback kind="info">Этого товара в магазине нет.</Feedback>}
          {task('wo', () => go('scan', { de: 'Ah, danke!', ru: 'А, спасибо!' }), { fill: { aisle: customer.askItem.aisle !== null ? AISLE_NAMES[customer.askItem.aisle] : '…' } })}
        </>
      )}

      {step === 'faster' && task('moment', () => go('scan', { de: 'Na gut.', ru: 'Ну ладно.' }))}

      {step === 'ageAsk' && pendingAge && (
        <>
          <Feedback kind="info">{pendingAge.product.emoji} <b>{pendingAge.product.de}</b> — продаётся только с <b>{pendingAge.product.age} лет</b>. Покупатель выглядит молодо.</Feedback>
          {task('ausweis', () => go('ageDecide', { de: 'Ja, klar, hier.', ru: 'Да, конечно, вот.' }))}
        </>
      )}

      {step === 'ageDecide' && pendingAge && customer.birth && (() => {
        const need = Math.max(...remaining.concat(customer.items).filter((i) => i.product.age).map((i) => i.product.age!))
        const age = ageOn(customer.birth)
        const decide = (allow: boolean) => {
          const correct = allow === age >= need
          award(correct, 15)
          if (!correct) mistake('age', `Покупателю ${age} лет, нужно ${need}+ — ${allow ? 'продавать было нельзя' : 'продавать было можно'}`)
          setFeedback({ kind: correct ? 'ok' : 'fail', text: `Покупателю ${age} ${age % 10 === 1 && age !== 11 ? 'год' : age % 10 >= 2 && age % 10 <= 4 && (age < 10 || age > 20) ? 'года' : 'лет'}. ${age >= need ? `Можно (нужно ${need}+).` : `Нельзя: нужно ${need}+.`}` })
          if (age >= need) {
            setAgeState('ok')
            const it = pendingAge
            setPendingAge(null)
            later(() => { go('scan', { de: 'Danke.', ru: 'Спасибо.' }); addLinesFor(it, Math.min(mult, it.qty)) }, 1400)
          } else {
            setAgeState('refused')
            later(() => go('ageRefuse', { de: 'Was? Echt jetzt?', ru: 'Что? Серьёзно?' }), 1400)
          }
        }
        return (
          <>
            <IdCard name={p.name} birth={customer.birth} />
            <div className="text-sm text-center text-stone-600">Посчитай возраст. Нужно: <b>{need}+</b></div>
            {feedback ? <Feedback kind={feedback.kind}>{feedback.text}</Feedback> : (
              <div className="grid grid-cols-2 gap-2">
                <Btn onClick={() => decide(true)} className="bg-emerald-600!">✅ Можно продать</Btn>
                <Btn onClick={() => decide(false)}>⛔ Нельзя</Btn>
              </div>
            )}
          </>
        )
      })()}

      {step === 'ageRefuse' && task('verweigern', () => {
        setRemaining((rs) => rs.filter((r) => !r.product.age))
        setLines((ls) => ls.map((l) => (customer.items.find((i) => i.uid === l.itemUid)?.product.age ? { ...l, voided: true } : l)))
        setPendingAge(null)
        go('scan', { de: 'Na toll… Dann eben ohne.', ru: 'Ну отлично… Тогда без этого.' })
      })}

      {step === 'storno' && (
        <div className="space-y-1.5">
          <div className="text-sm font-semibold">Какую позицию отменить? Тапни строку:</div>
          {lines.filter((l) => l.kind === 'item' && !l.voided).map((l) => (
            <button key={l.id} onClick={() => {
              if (l.itemUid === customer.stornoUid) go('stornoSay', line)
              else {
                sfx.error()
                mistake('storno', `Выбрала для сторно не ту позицию: «${l.label}»`)
                setWarn(`Нет — покупатель отказывается от другого товара. Перечитай реплику.`)
              }
            }} className="w-full flex justify-between rounded-xl bg-white border border-stone-300 px-3 py-2 text-left active:bg-stone-100">
              <span>{l.qty > 1 ? `${l.qty} × ` : ''}{l.label}</span><span className="font-mono">{formatEuro(l.price)}</span>
            </button>
          ))}
        </div>
      )}

      {step === 'stornoSay' && task('storno', () => {
        setLines((ls) => ls.map((l) => (l.itemUid === customer.stornoUid ? { ...l, voided: true } : l)))
        setStornoDone(true)
        sfx.beep()
        go('scan', { de: '(Kollegin) Storno ist drin. — Danke!', ru: '(Коллега) Сторно сделано. — Спасибо!' })
      })}

      {step === 'total' && task('total', () => go('payMethod', { de: '…', ru: '(ждёт)' }), { amount: total })}

      {step === 'payMethod' && task('barOderKarte', () => {
        if (customer.event === 'forgot' && !eventsDone.has('forgot')) {
          setEventsDone((s) => new Set(s).add('forgot'))
          go('forgot', { de: 'Oh nein! Ich hab mein Portemonnaie vergessen!', ru: 'О нет! Я забыл(а) кошелёк!' })
          return
        }
        if (customer.pay === 'card') {
          if (customer.cashback) go('cashbackAsk', { de: `Mit Karte. Und kann ich noch ${euroToGerman(customer.cashback)} abheben?`, ru: `Картой. И можно ещё снять ${formatEuro(customer.cashback)}?` })
          else go('card', { de: 'Mit Karte, bitte.', ru: 'Картой, пожалуйста.' })
        } else later(startCash, 0)
      })}

      {step === 'forgot' && task('vergessen', () => {
        go('card', { de: 'Ach, warten Sie — ich kann ja mit dem Handy zahlen!', ru: 'А, подождите — я же могу оплатить телефоном!' })
      })}

      {step === 'cashbackAsk' && task('abheben', () => go('cashbackEnter', { de: `${euroToGerman(customer.cashback)}, bitte.`, ru: 'Сумму — какую услышала.' }))}

      {step === 'cashbackEnter' && (
        <>
          <Feedback kind="info">Введи сумму, которую покупатель хочет снять (послушай ещё раз 🔊, если не поняла).</Feedback>
          <Keypad label="Auszahlung" confirm="Добавить выдачу" quick={[2000, 5000, 10000, 15000, 20000]} onConfirm={(v) => {
            if (v !== customer.cashback) {
              sfx.error()
              mistake('numbersHear', `Выдача наличных: услышала ${formatEuro(v)}, а было ${formatEuro(customer.cashback)}`)
              setWarn(`Нет, покупатель сказал «${euroToGerman(customer.cashback)}» = ${formatEuro(customer.cashback)}.`)
              return
            }
            sfx.beep()
            setCashback(v)
            setLines((ls) => [...ls, { id: 'cb', label: 'Bargeldauszahlung', qty: 1, price: v, kind: 'cashback' }])
            go('card', { de: 'Super, danke.', ru: 'Супер, спасибо.' })
          }} />
        </>
      )}

      {step === 'card' && task('karteBitte', runTerminal)}

      {step === 'terminal' && (
        <div className="rounded-2xl bg-stone-900 text-white p-4 text-center">
          <div className="text-4xl mb-2">💳</div>
          <div className="lcd rounded-lg py-3 text-lg">{formatEuro(total)}</div>
          <div className="mt-2 text-sm">{terminalMsg}</div>
        </div>
      )}

      {step === 'declined' && task('abgelehnt', () => {
        if (cashback) {
          setLines((ls) => ls.filter((l) => l.kind !== 'cashback'))
          setCashback(0)
        }
        setLine({ de: 'Komisch… Dann zahle ich eben bar.', ru: 'Странно… Тогда заплачу наличными.' })
        later(startCash, 1500)
      })}

      {step === 'cashbackGive' && (
        <>
          {feedback && <Feedback kind={feedback.kind}>{feedback.text}</Feedback>}
          <Feedback kind="info">Выдай покупателю <b>{formatEuro(cashback)}</b> наличными из кассы.</Feedback>
          <CashDrawer onGive={onGiveCashback} showTraySum={level === 1} giveLabel="Отдать деньги" />
        </>
      )}

      {step === 'cash' && payment && (
        <>
          <div className="rounded-2xl bg-amber-100 border border-amber-300 p-2.5">
            <div className="text-xs text-amber-900 mb-1.5">На прилавке от покупателя:</div>
            <MoneyRow pieces={counter} />
            {bigNote && level >= 2 && (
              <button onClick={() => { setNoteChecked(true); sfx.ok(); setWarn(null) }} disabled={noteChecked}
                className="mt-2 w-full rounded-lg bg-white border border-amber-400 py-2 text-sm font-semibold disabled:opacity-60">
                {noteChecked ? '✓ Купюра настоящая (защитные знаки на месте)' : '🔍 Проверить купюру'}
              </button>
            )}
          </div>
          <Keypad label="BAR gegeben" confirm="BAR ⏎" quick={[500, 1000, 2000, 5000, 10000]} onConfirm={onEnterGiven} />
          <p className="text-[11px] text-stone-500">Введи, сколько дал покупатель: цифры заполняются справа (2-0-0-2 → 20,02 €) или быстрые кнопки купюр.</p>
        </>
      )}

      {step === 'passt' && task('passt', () => go('bon', { de: 'Gerne.', ru: 'Пожалуйста.' }))}

      {step === 'change' && (
        <>
          {lateNotice && <Feedback kind="info">⚠️ Покупатель доложил монеты <b>после</b> того, как ты ввела сумму. Касса считала сдачу от {formatEuro(entered ?? 0)} — теперь посчитай сама: {formatEuro(counterSum)} − {formatEuro(amountDue)}.</Feedback>}
          <div className="rounded-xl bg-amber-100 border border-amber-300 p-2">
            <div className="text-xs text-amber-900 mb-1">Получено от покупателя: <b>{formatEuro(counterSum)}</b></div>
            <MoneyRow pieces={counter} small />
          </div>
          {feedback && <Feedback kind={feedback.kind}>{feedback.text}</Feedback>}
          {!changeOk && emptyDenoms.length > 0 && !askCents && (
            <button onClick={() => go('askCoins')} className="w-full rounded-xl bg-sun border border-amber-400 py-2.5 font-semibold active:brightness-95">
              🪙 Не хватает мелочи — попросить у покупателя
            </button>
          )}
          {!changeOk && <CashDrawer onGive={onGiveChange} showTraySum={level === 1} empty={emptyDenoms} />}
        </>
      )}

      {step === 'askCoins' && (() => {
        const ch = counterSum - amountDue
        const hintAsk = smallestAsk(ch, available)
        return (
          <>
            <Feedback kind="info">
              В кассе закончились монеты: <b>{emptyDenoms.map((d) => `${d} ct`).join(', ')}</b>. Сдача сейчас {formatEuro(ch)} — её не собрать.
              Сколько центов попросить у покупателя, чтобы сдача стала «удобной»?
              {level === 1 && hintAsk && <> Подсказка: <b>{hintAsk} ct</b> → сдача {formatEuro(ch + hintAsk)}.</>}
            </Feedback>
            <Keypad label="Попросить" confirm="Попросить" onConfirm={(v) => {
              if (v < 1 || v > 99) { sfx.error(); setWarn('Проси только мелочь: от 1 до 99 центов.'); return }
              if (!bestChange(ch + v, available)) {
                sfx.error()
                setWarn(`С ${v} ct сдача будет ${formatEuro(ch + v)} — её тоже не собрать без ${emptyDenoms.map((d) => `${d} ct`).join('/')}. Подумай ещё.`)
                return
              }
              setAskCents(v)
              go('askCoinsSay')
            }} />
            <Btn variant="ghost" className="w-full" onClick={() => go('change')}>Назад к ящику</Btn>
          </>
        )
      })()}

      {step === 'askCoinsSay' && task('centsBitte', () => {
        const coins = optimalChange(askCents, COINS)
        sfx.coin()
        setCounter((c) => [...c, ...coins])
        setEntered(counterSum + askCents)
        go('change', { de: `Ja, Moment… hier, ${euroToGerman(askCents)}.`, ru: `Да, минутку… вот, ${askCents} ct.` })
      }, { amount: askCents })}

      {step === 'changeSay' && task('rueckgeld', () => go('bon', { de: 'Danke!', ru: 'Спасибо!' }), { amount: expectedChange })}

      {step === 'bon' && task('bon', () => go('bonReply', customer.wantsBon ? { de: 'Ja, gerne.', ru: 'Да, пожалуйста.' } : { de: 'Nein danke, brauche ich nicht.', ru: 'Нет, спасибо, не нужно.' }))}

      {step === 'bonReply' && (
        customer.wantsBon
          ? <Btn className="w-full" variant="sun" onClick={() => { sfx.beep(); go('bye', { de: 'Danke!', ru: 'Спасибо!' }) }}>🧾 Отдать чек</Btn>
          : <Btn className="w-full" variant="secondary" onClick={() => go('bye', line)}>Чек не нужен — дальше</Btn>
      )}

      {step === 'bye' && task('bye', () => go('done', { de: 'Danke, Ihnen auch! Tschüss!', ru: 'Спасибо, и вам! Пока!' }))}

      {step === 'done' && (
        <Btn className="w-full text-lg py-4" onClick={finish}>Следующий →</Btn>
      )}
    </div>
  )

  function scanIntro(): Line {
    const parts: Line[] = []
    if (customer.pfandbon) parts.push({ de: 'Hier ist noch mein Pfandbon.', ru: 'Вот ещё мой чек за бутылки.' })
    if (customer.wantsTuete) parts.push({ de: 'Und eine Tüte, bitte.', ru: 'И пакет, пожалуйста.' })
    if (!parts.length) return { de: 'So, das ist alles.', ru: 'Так, это всё.' }
    return { de: parts.map((x) => x.de).join(' '), ru: parts.map((x) => x.ru).join(' ') }
  }
}

