import { useMemo, useState } from 'react'
import { CASHIER, CUSTOMER_LINES } from '../data/phrases'
import { MicTask } from '../components/MicTask'
import { Btn, Card, Feedback, TopBar } from '../components/ui'
import { speak } from '../speech/tts'
import { getProgress } from '../store/progress'
import { getSettings } from '../store/storage'
import { sfx } from '../speech/sfx'

const SAY = Object.values(CASHIER).filter((p) => !p.needsAmount && !p.de.includes('{'))

function shuffle<T>(a: T[]): T[] {
  return [...a].sort(() => Math.random() - 0.5)
}

export function PhrasesDrill({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<'say' | 'listen' | null>(null)
  if (mode === 'say') return <SayDrill onBack={() => setMode(null)} />
  if (mode === 'listen') return <ListenDrill onBack={() => setMode(null)} />
  return (
    <div className="min-h-full">
      <TopBar title="Фразы на кассе" onBack={onBack} />
      <div className="p-4 max-w-lg mx-auto space-y-3">
        <Btn className="w-full py-5 text-lg" onClick={() => setMode('say')}>🗣️ Говорить как кассир</Btn>
        <Btn className="w-full py-5 text-lg" variant="sun" onClick={() => setMode('listen')}>👂 Понимать покупателя</Btn>
        <p className="text-sm text-stone-500 px-1">Сначала идут фразы, которые у тебя получаются хуже всего.</p>
      </div>
    </div>
  )
}

function SayDrill({ onBack }: { onBack: () => void }) {
  const order = useMemo(() => {
    const pr = getProgress().phrases
    const rate = (id: string) => (pr[id] ? pr[id].ok / pr[id].tries : -1)
    return shuffle(SAY).sort((a, b) => rate(a.id) - rate(b.id))
  }, [])
  const [i, setI] = useState(0)
  const [done, setDone] = useState(false)
  const p = order[i % order.length]
  return (
    <div className="min-h-full pb-6">
      <TopBar title="Говорить" onBack={onBack} right={<span className="text-sm font-mono">{(i % order.length) + 1}/{order.length}</span>} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        <MicTask key={i} phrase={p} hintOpen={getSettings().level === 1} onDone={() => setDone(true)} />
        {done && <Btn className="w-full py-4" onClick={() => { setDone(false); setI((x) => x + 1) }}>Следующая фраза →</Btn>}
      </div>
    </div>
  )
}

function ListenDrill({ onBack }: { onBack: () => void }) {
  const order = useMemo(() => shuffle(CUSTOMER_LINES), [])
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const line = order[i % order.length]
  const options = useMemo(() => shuffle([line.ru, ...shuffle(CUSTOMER_LINES.filter((l) => l !== line)).slice(0, 3).map((l) => l.ru)]), [i])
  const play = () => speak(line.de, { rate: getSettings().rate, voiceIndex: i % 3 })
  return (
    <div className="min-h-full pb-6">
      <TopBar title="Понимать покупателя" onBack={onBack} right={<span className="text-sm font-mono">✓{score}</span>} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        <Card className="p-4 text-center space-y-2">
          <button onClick={play} className="text-5xl w-24 h-24 rounded-full bg-sun shadow active:scale-95">🔊</button>
          <div className="text-sm text-stone-500">Послушай и выбери, что сказал покупатель</div>
          {picked && <div className="font-semibold text-lg">{line.de}</div>}
        </Card>
        <div className="space-y-2">
          {options.map((o) => {
            const state = picked ? (o === line.ru ? 'bg-emerald-100 border-emerald-400' : o === picked ? 'bg-red-100 border-red-400' : 'opacity-60') : ''
            return (
              <button key={o} disabled={!!picked} onClick={() => {
                setPicked(o)
                if (o === line.ru) { sfx.ok(); setScore((s) => s + 1) } else sfx.error()
              }} className={`w-full text-left rounded-xl border border-stone-300 bg-white px-3 py-3 ${state}`}>{o}</button>
            )
          })}
        </div>
        {picked && (
          <>
            <Feedback kind={picked === line.ru ? 'ok' : 'fail'}>{picked === line.ru ? 'Верно!' : `Правильно: ${line.ru}`}</Feedback>
            <Btn className="w-full py-4" onClick={() => { setPicked(null); setI((x) => x + 1); setTimeout(() => speak(order[(i + 1) % order.length].de, { rate: getSettings().rate, voiceIndex: (i + 1) % 3 }), 150) }}>Дальше →</Btn>
          </>
        )}
      </div>
    </div>
  )
}
