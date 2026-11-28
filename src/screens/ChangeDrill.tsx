import { useMemo, useRef, useState } from 'react'
import { describePieces, formatEuro, generateCashPayment, optimalChange, rand, seededRng, sum } from '../engine/money'
import { CashDrawer } from '../components/CashDrawer'
import { MoneyRow } from '../components/Money'
import { Btn, Card, Feedback, TopBar } from '../components/ui'
import { addDrill, addMistake } from '../store/progress'
import { getSettings } from '../store/storage'
import { sfx } from '../speech/sfx'

const ROUNDS = 10

/** Сдача-спринт: сумма + деньги покупателя → собрать сдачу из ящика. */
export function ChangeDrill({ onBack }: { onBack: () => void }) {
  const { level, changeMode } = getSettings()
  const rng = useMemo(() => seededRng(Date.now() % 1e9), [])
  const make = () => {
    const max = level === 1 ? 2000 : level === 2 ? 6000 : 15000
    let total = rand(rng, 50, max)
    if (level === 1) total = Math.round(total / 10) * 10 || 50 // на первом уровне — без 1–2 ц.
    let pay = generateCashPayment(total, rng, Math.max(2, level) as 2 | 3)
    while (sum(pay.pieces) + sum(pay.lateCoins) === total) pay = generateCashPayment(total, rng, 2)
    return { total, given: [...pay.pieces, ...pay.lateCoins] }
  }
  const [task, setTask] = useState(make)
  const [round, setRound] = useState(1)
  const [correct, setCorrect] = useState(0)
  const [firstTry, setFirstTry] = useState(true)
  const [fb, setFb] = useState<{ kind: 'ok' | 'close' | 'fail'; text: string } | null>(null)
  const [solved, setSolved] = useState(false)
  const [finished, setFinished] = useState(false)
  const start = useRef(Date.now())
  const [showChange, setShowChange] = useState(changeMode === 'realistic')

  const change = sum(task.given) - task.total

  const give = (pieces: number[]) => {
    const g = sum(pieces)
    const opt = optimalChange(change)
    if (g === change) {
      sfx.ok()
      if (firstTry) setCorrect((c) => c + 1)
      setSolved(true)
      setFb(pieces.length > opt.length
        ? { kind: 'close', text: `Верно! Но меньше монет: ${describePieces(opt)}.` }
        : { kind: 'ok', text: `Верно: ${describePieces(pieces)}` })
    } else {
      sfx.error()
      if (firstTry) addMistake('change')
      setFirstTry(false)
      setFb({ kind: 'fail', text: `Собрала ${formatEuro(g)} — нужно ${formatEuro(change)}. Ещё раз!` })
    }
  }

  const next = () => {
    if (round >= ROUNDS) {
      addDrill('change', correct, ROUNDS, Date.now() - start.current)
      setFinished(true)
      return
    }
    setRound((r) => r + 1)
    setTask(make())
    setFb(null)
    setSolved(false)
    setFirstTry(true)
  }

  if (finished) {
    const secs = Math.round((Date.now() - start.current) / 1000)
    return (
      <div className="min-h-full">
        <TopBar title="Сдача-спринт" onBack={onBack} />
        <div className="p-4 max-w-lg mx-auto space-y-3">
          <Card className="p-5 text-center">
            <div className="text-5xl">{correct === ROUNDS ? '🏆' : '💶'}</div>
            <div className="text-3xl font-bold mt-1">{correct} / {ROUNDS}</div>
            <div className="text-stone-500">с первой попытки · {secs} сек</div>
          </Card>
          <Btn className="w-full" onClick={() => { setFinished(false); setRound(1); setCorrect(0); setTask(make()); setFb(null); setSolved(false); setFirstTry(true); start.current = Date.now() }}>Ещё раз</Btn>
          <Btn className="w-full" variant="secondary" onClick={onBack}>На главную</Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full pb-6">
      <TopBar title="Сдача-спринт" onBack={onBack} right={<span className="text-sm font-mono">{round}/{ROUNDS} · ✓{correct}</span>} />
      <div className="p-3 max-w-lg mx-auto space-y-2.5">
        <div className="lcd rounded-2xl p-3 border-4 border-stone-700">
          <div className="flex justify-between text-lg"><span>SUMME</span><b className="tabular-nums">{formatEuro(task.total)}</b></div>
          <div className="flex justify-between text-sm opacity-80"><span>BAR gegeben</span><span className="tabular-nums">{formatEuro(sum(task.given))}</span></div>
          <div className="flex justify-between text-xl text-sun font-bold">
            <span>RÜCKGELD</span>
            {showChange || solved ? <span className="tabular-nums">{formatEuro(change)}</span> : <button onClick={() => setShowChange(true)} className="text-sm underline">??? показать</button>}
          </div>
        </div>
        <div className="rounded-xl bg-amber-100 border border-amber-300 p-2">
          <div className="text-xs text-amber-900 mb-1">Покупатель дал:</div>
          <MoneyRow pieces={task.given} small />
        </div>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
        {solved ? <Btn className="w-full py-4 text-lg" onClick={next}>{round >= ROUNDS ? 'Итог' : 'Дальше →'}</Btn> : <CashDrawer key={round} onGive={give} showTraySum={level === 1} />}
      </div>
    </div>
  )
}
