import { useEffect, useMemo, useState } from 'react'
import { formatEuro, rand, seededRng } from '../engine/money'
import { euroToGerman } from '../engine/germanNumbers'
import { speak } from '../speech/tts'
import { hasClip, loadVoiceManifest, playClip } from '../speech/voice'
import { NUMBER_CLIPS } from '../data/numberClips'
import { numberClipId } from '../data/voiceLines'
import { Keypad } from '../components/Keypad'
import { MicTask } from '../components/MicTask'
import { CASHIER } from '../data/phrases'
import { Btn, Card, Feedback, TopBar } from '../components/ui'
import { addDrill, addMistake } from '../store/progress'
import { getSettings } from '../store/storage'
import { sfx } from '../speech/sfx'

const ROUNDS = 10

function makeAmount(rng: () => number, level: number) {
  const max = level === 1 ? 2000 : level === 2 ? 9999 : 25000
  // по возможности — суммы с живой озвучкой
  const voiced = NUMBER_CLIPS.filter((c) => c <= max && hasClip(numberClipId(c)))
  if (voiced.length > 20 && rng() < 0.85) return voiced[Math.floor(rng() * voiced.length)]
  return rand(rng, 1, max)
}

export function NumbersDrill({ onBack }: { onBack: () => void }) {
  const { level, rate } = getSettings()
  const rng = useMemo(() => seededRng(Date.now() % 1e9), [])
  const [mode, setMode] = useState<'hear' | 'speak' | null>(null)
  const [amount, setAmount] = useState(() => makeAmount(rng, level))
  const [round, setRound] = useState(1)
  const [correct, setCorrect] = useState(0)
  const [fb, setFb] = useState<{ kind: 'ok' | 'fail'; text: string } | null>(null)
  const [finished, setFinished] = useState(false)
  const [startAt] = useState(Date.now())
  const [speed, setSpeed] = useState(rate)

  const play = (a = amount, r = speed) =>
    hasClip(numberClipId(a)) && r >= 0.9 && r <= 1.0
      ? playClip(numberClipId(a), `Das macht ${euroToGerman(a)}.`)
      : speak(`Das macht ${euroToGerman(a)}.`, { rate: r })
  useEffect(() => {
    void loadVoiceManifest()
  }, [])

  const next = () => {
    if (round >= ROUNDS) {
      addDrill(`numbers-${mode}`, correct, ROUNDS, Date.now() - startAt)
      setFinished(true)
      return
    }
    const a = makeAmount(rng, level)
    setAmount(a)
    setRound((r) => r + 1)
    setFb(null)
    if (mode === 'hear') setTimeout(() => play(a), 200)
  }

  if (!mode) {
    return (
      <div className="min-h-full">
        <TopBar title="Числа и суммы" onBack={onBack} />
        <div className="p-4 max-w-lg mx-auto space-y-3">
          <Card className="p-4 text-sm text-stone-600 space-y-1">
            <p>В немецком десятки и единицы «наоборот»: <b>47 = sieben·und·vierzig</b> (семь-и-сорок).</p>
            <p>На кассе говорят коротко: «zwölf fünfzig» = 12,50 €, «neunundneunzig Cent» = 0,99 €.</p>
          </Card>
          <Btn className="w-full py-5 text-lg" onClick={() => { setMode('hear'); setTimeout(() => play(), 200) }}>👂 Понимать на слух</Btn>
          <Btn className="w-full py-5 text-lg" variant="sun" onClick={() => setMode('speak')}>🗣️ Называть вслух</Btn>
        </div>
      </div>
    )
  }

  if (finished) {
    return (
      <div className="min-h-full">
        <TopBar title="Числа и суммы" onBack={onBack} />
        <div className="p-4 max-w-lg mx-auto space-y-3">
          <Card className="p-5 text-center">
            <div className="text-5xl">🔢</div>
            <div className="text-3xl font-bold mt-1">{correct} / {ROUNDS}</div>
          </Card>
          <Btn className="w-full" onClick={() => { setFinished(false); setRound(1); setCorrect(0); setFb(null); setMode(null) }}>Ещё раз</Btn>
          <Btn className="w-full" variant="secondary" onClick={onBack}>На главную</Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full pb-6">
      <TopBar title={mode === 'hear' ? 'Сумма на слух' : 'Назови сумму'} onBack={() => setMode(null)} right={<span className="text-sm font-mono">{round}/{ROUNDS} · ✓{correct}</span>} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        {mode === 'hear' ? (
          <>
            <Card className="p-4 text-center space-y-2">
              <button onClick={() => play()} className="text-5xl w-24 h-24 rounded-full bg-sun shadow active:scale-95">🔊</button>
              <div className="flex justify-center gap-2 text-sm">
                {[0.7, 0.95, 1.2].map((r) => (
                  <button key={r} onClick={() => { setSpeed(r); play(amount, r) }}
                    className={`px-3 py-1 rounded-full border ${speed === r ? 'bg-ink text-white' : 'bg-white'}`}>
                    {r < 0.8 ? '🐢 медленно' : r < 1 ? 'обычно' : '🐇 быстро'}
                  </button>
                ))}
              </div>
            </Card>
            {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
            {fb ? <Btn className="w-full py-4" onClick={next}>Дальше →</Btn> : (
              <Keypad label="Что услышала?" confirm="Проверить" onConfirm={(v) => {
                if (v === amount) { sfx.ok(); setCorrect((c) => c + 1); setFb({ kind: 'ok', text: `✅ ${formatEuro(amount)} — «${euroToGerman(amount)}»` }) }
                else { sfx.error(); addMistake('numbersHear'); setFb({ kind: 'fail', text: `❌ Ты ввела ${formatEuro(v)}. Было: ${formatEuro(amount)} — «${euroToGerman(amount)}»` }) }
              }} />
            )}
          </>
        ) : (
          <>
            <div className="lcd rounded-2xl p-4 text-center text-4xl tabular-nums border-4 border-stone-700">{formatEuro(amount)}</div>
            {fb ? (
              <>
                <Feedback kind={fb.kind}>{fb.text}</Feedback>
                <Btn className="w-full py-4" onClick={next}>Дальше →</Btn>
              </>
            ) : (
              <MicTask key={round} phrase={CASHIER.total} amount={amount} hintOpen={level === 1} onDone={(r) => {
                if (r === 'ok') setCorrect((c) => c + 1)
                setFb({ kind: r === 'ok' ? 'ok' : 'fail', text: `«Das macht ${euroToGerman(amount)}»` })
              }} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
