import { useMemo, useState } from 'react'
import { generateCustomer, type ForcedScenario } from '../engine/customer'
import { formatEuro, seededRng } from '../engine/money'
import { CustomerSession, type CustomerResult } from './CustomerSession'
import { TopBar, Btn, Card } from '../components/ui'
import { addShift } from '../store/progress'
import { getSettings } from '../store/storage'

export function ShiftScreen({ onBack, forced, count, title }: { onBack: () => void; forced?: ForcedScenario; count?: number; title?: string }) {
  const level = getSettings().level
  const total = count ?? (level === 1 ? 4 : level === 2 ? 6 : 8)
  const [seed] = useState(() => Date.now() % 1e9)
  const rng = useMemo(() => seededRng(seed), [seed])
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState<CustomerResult[]>([])
  const customer = useMemo(() => generateCustomer(idx + 1, forced === 'ageMinor' || forced === 'age' ? Math.max(2, level) as 2 | 3 : level, rng, forced), [idx])

  const done = results.length >= total
  const points = results.reduce((a, r) => a + r.points, 0)
  const max = results.reduce((a, r) => a + r.maxPoints, 0)

  const onFinish = (r: CustomerResult) => {
    const next = [...results, r]
    setResults(next)
    if (next.length >= total && !forced) {
      addShift({
        date: new Date().toISOString(), level, customers: next.length,
        seconds: next.reduce((a, x) => a + x.seconds, 0),
        score: Math.round((next.reduce((a, x) => a + x.points, 0) / Math.max(1, next.reduce((a, x) => a + x.maxPoints, 0))) * 100),
        mistakes: next.reduce((a, x) => a + x.mistakes.length, 0),
        cashDiff: next.reduce((a, x) => a + x.cashDiff, 0),
      })
    }
    if (next.length < total) setIdx((i) => i + 1)
    window.scrollTo({ top: 0 })
  }

  if (done) {
    const cashDiff = results.reduce((a, r) => a + r.cashDiff, 0)
    const secs = results.reduce((a, r) => a + r.seconds, 0)
    const all = results.flatMap((r, i) => r.mistakes.map((m) => ({ ...m, n: i + 1 })))
    const pct = Math.round((points / Math.max(1, max)) * 100)
    return (
      <div className="min-h-full pb-8">
        <TopBar title={forced ? 'Ситуация пройдена' : 'Kassenabrechnung'} onBack={onBack} />
        <div className="p-4 space-y-3 max-w-lg mx-auto">
          <Card className="p-4 text-center">
            <div className="text-5xl mb-1">{pct >= 90 ? '🏆' : pct >= 70 ? '👍' : '💪'}</div>
            <div className="text-3xl font-bold">{pct}%</div>
            <div className="text-stone-500">{points} из {max} баллов · {results.length} покупател{results.length === 1 ? 'ь' : 'ей'} · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')} мин</div>
          </Card>
          <Card className="p-4">
            <div className="font-semibold mb-1">Касса в конце смены</div>
            {cashDiff === 0 ? (
              <div className="text-emerald-700">✅ Касса сходится до цента. Kassendifferenz: 0,00 €</div>
            ) : (
              <div className={cashDiff > 0 ? 'text-amber-700' : 'text-red-700'}>
                {cashDiff > 0 ? 'Излишек' : 'Недостача'}: <b>{formatEuro(Math.abs(cashDiff))}</b>
                <div className="text-xs text-stone-500 mt-1">{cashDiff > 0 ? 'Ты дала покупателям меньше сдачи, чем нужно.' : 'Ты дала покупателям больше сдачи, чем нужно.'} (Считается только первая попытка.)</div>
              </div>
            )}
          </Card>
          <Card className="p-4">
            <div className="font-semibold mb-2">Ошибки ({all.length})</div>
            {all.length === 0 && <div className="text-emerald-700">Ни одной ошибки — супер!</div>}
            <ul className="space-y-1.5 text-sm">
              {all.map((m, i) => (
                <li key={i} className="flex gap-2"><span className="text-stone-400 w-5 shrink-0">#{m.n}</span><span>{m.text}</span></li>
              ))}
            </ul>
          </Card>
          <Btn className="w-full" onClick={onBack}>Готово</Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full pb-8">
      <TopBar
        title={title ?? `Смена · уровень ${level}`}
        onBack={() => { if (results.length === 0 || confirm('Закончить смену? Прогресс этой смены не сохранится.')) onBack() }}
        right={<span className="text-sm font-mono bg-white/15 rounded-full px-2.5 py-0.5">👥 {idx + 1}/{total}</span>}
      />
      <div className="p-3 max-w-lg mx-auto">
        <CustomerSession key={idx} customer={customer} level={level} rng={rng} forced={forced} onFinish={onFinish} />
      </div>
    </div>
  )
}
