import { getProgress, MISTAKE_RU, resetProgress, type MistakeKind } from '../store/progress'
import { CASHIER } from '../data/phrases'
import { formatEuro } from '../engine/money'
import { Btn, Card, TopBar } from '../components/ui'
import { useState } from 'react'

export function Stats({ onBack }: { onBack: () => void }) {
  const [p, setP] = useState(getProgress)
  const mistakes = Object.entries(p.mistakes).sort((a, b) => b[1]! - a[1]!) as [MistakeKind, number][]
  const phrases = Object.entries(p.phrases).map(([id, r]) => ({ id, ...r, rate: r.ok / r.tries })).sort((a, b) => a.rate - b.rate)
  const drill = (id: string, label: string) => {
    const d = p.drills[id]
    if (!d) return null
    return <div className="flex justify-between text-sm"><span>{label}</span><span>{Math.round((d.correct / d.total) * 100)}% · {d.rounds} раз{d.bestMs ? ` · рекорд ${Math.round(d.bestMs / 1000)} с` : ''}</span></div>
  }
  return (
    <div className="min-h-full pb-8">
      <TopBar title="Прогресс" onBack={onBack} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        <Card className="p-3">
          <div className="font-bold mb-2">Смены</div>
          {!p.shifts.length && <div className="text-sm text-stone-500">Ещё не было ни одной смены.</div>}
          <div className="space-y-1">
            {p.shifts.slice(0, 10).map((s, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span>{new Date(s.date).toLocaleDateString('ru-RU')} · ур. {s.level}</span>
                <span><b>{s.score}%</b> · ошибок {s.mistakes}{s.cashDiff ? ` · касса ${s.cashDiff > 0 ? '+' : '−'}${formatEuro(Math.abs(s.cashDiff))}` : ''}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-3 space-y-1">
          <div className="font-bold mb-1">Тренировки</div>
          {drill('change', '💶 Сдача-спринт')}
          {drill('numbers-hear', '👂 Суммы на слух')}
          {drill('numbers-speak', '🗣️ Суммы вслух')}
          {!Object.keys(p.drills).length && <div className="text-sm text-stone-500">Пока пусто.</div>}
        </Card>
        <Card className="p-3">
          <div className="font-bold mb-2">Частые ошибки</div>
          {!mistakes.length && <div className="text-sm text-stone-500">Ошибок нет 🎉</div>}
          {mistakes.map(([k, n]) => <div key={k} className="flex justify-between text-sm"><span>{MISTAKE_RU[k]}</span><b>{n}</b></div>)}
        </Card>
        <Card className="p-3">
          <div className="font-bold mb-2">Фразы (сначала самые трудные)</div>
          {!phrases.length && <div className="text-sm text-stone-500">Пока пусто.</div>}
          {phrases.map((r) => (
            <div key={r.id} className="flex justify-between text-sm gap-2">
              <span className="truncate">{CASHIER[r.id]?.de.replace('{amount}', '…') ?? r.id}</span>
              <span className={r.rate < 0.6 ? 'text-red-600' : 'text-emerald-700'}>{r.ok}/{r.tries}</span>
            </div>
          ))}
        </Card>
        <Btn variant="ghost" className="w-full" onClick={() => { if (confirm('Удалить весь прогресс?')) { resetProgress(); setP(getProgress()) } }}>Сбросить прогресс</Btn>
      </div>
    </div>
  )
}
