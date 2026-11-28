import { useMemo, useState } from 'react'
import type { CashierPhrase } from '../data/phrases'
import { CASHIER } from '../data/phrases'
import { listenOnce, recognitionSupported, stopListening } from '../speech/recognition'
import { getMic, micErrorText, recordUtterance, type MicError } from '../speech/mic'
import { onWhisperProgress, transcribe, whisperReady } from '../speech/whisper'
import { speak } from '../speech/tts'
import { playClip } from '../speech/voice'
import { cashierClipId } from '../data/voiceLines'
import { matchPhrase, type MatchVerdict } from '../engine/matcher'
import { euroToGerman, parseAmount } from '../engine/germanNumbers'
import { formatEuro } from '../engine/money'
import { getSettings } from '../store/storage'
import { addMistake, addPhraseTry } from '../store/progress'
import { sfx } from '../speech/sfx'
import { Feedback } from './ui'

export type TaskResult = 'ok' | 'close' | 'fail'

/** Встроенное распознавание сломалось в этой сессии — дальше только Whisper. */
let sessionWhisper = false

interface Props {
  phrase: CashierPhrase
  amount?: number // ожидаемая сумма (центы) для фраз с суммой
  fill?: Record<string, string> // подстановки, напр. {aisle: 'Gang drei'}
  onDone: (r: TaskResult) => void
  /** Показывать немецкую подсказку сразу (уровень 1). */
  hintOpen?: boolean
  /** Компактный вид для игры. */
  compact?: boolean
}

function fillText(s: string, amount?: number, fill?: Record<string, string>, acc = false) {
  let out = s
  if (amount !== undefined) out = out.replace('{amount}', euroToGerman(amount, acc)).replace('{amountRu}', formatEuro(amount))
  for (const [k, v] of Object.entries(fill ?? {})) out = out.replace(`{${k}}`, v)
  return out.charAt(0).toUpperCase() + out.slice(1)
}

/** Неправильные суммы, похожие на верную, — главные ловушки немецких чисел. */
function trickyAmounts(c: number): number[] {
  const e = Math.floor(c / 100)
  const ct = c % 100
  const swap = (n: number) => (n >= 10 && n % 10 !== 0 ? (n % 10) * 10 + Math.floor(n / 10) : n + 10)
  const set = e === 0
    ? new Set<number>([swap(ct), ct + 10, ct * 10].filter((x) => x < 100))
    : new Set<number>([swap(e) * 100 + ct, e * 100 + swap(ct), (e + 1) * 100 + ct, e * 100 + ((ct + 10) % 100)])
  set.delete(c)
  return [...set].filter((x) => x > 0).slice(0, 2)
}

export function MicTask({ phrase, amount, fill, onDone, hintOpen, compact }: Props) {
  const settings = getSettings()
  const canMic = settings.mic && (recognitionSupported() || !!navigator.mediaDevices?.getUserMedia)
  const [state, setState] = useState<'idle' | 'listening' | 'result'>('idle')
  const [live, setLive] = useState('')
  const [verdict, setVerdict] = useState<{ v: MatchVerdict; heard: string; msg?: string } | null>(null)
  const [tries, setTries] = useState(0)
  const [hint, setHint] = useState(!!hintOpen)
  const [choiceMode, setChoiceMode] = useState(!canMic)
  const [micError, setMicError] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const [whisperMsg, setWhisperMsg] = useState<string | null>(null)

  const target = fillText(phrase.de, amount, fill, phrase.accusative)
  const targetRu = fillText(phrase.ru, amount, fill)

  const choices = useMemo(() => {
    let wrong: string[]
    if (phrase.needsAmount && amount !== undefined) {
      wrong = trickyAmounts(amount).map((a) => fillText(phrase.de, a, fill, phrase.accusative))
    } else {
      const others = Object.values(CASHIER).filter((p) => p.id !== phrase.id && !p.needsAmount)
      wrong = others.sort(() => Math.random() - 0.5).slice(0, 2).map((p) => fillText(p.de, undefined, fill))
    }
    return [target, ...wrong].sort(() => Math.random() - 0.5)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const evaluate = (alts: string[]) => {
    let v: MatchVerdict
    let msg: string | undefined
    if (phrase.needsAmount && amount !== undefined) {
      const heardAmounts = alts.map(parseAmount)
      const right = heardAmounts.some((a) => a === amount)
      const got = heardAmounts.find((a) => a !== null)
      if (right) v = 'ok'
      else {
        v = 'fail'
        msg = got != null ? `Услышала сумму ${formatEuro(got)}, а нужно ${formatEuro(amount)}.` : 'Не услышала сумму.'
        addMistake('amountSpoken')
      }
    } else {
      const m = matchPhrase(alts, phrase.variants.map((x) => fillText(x, amount, fill)))
      v = m.verdict
    }
    addPhraseTry(phrase.id, v === 'ok')
    if (v === 'ok') sfx.ok()
    else if (v === 'fail') sfx.error()
    setVerdict({ v, heard: alts[0] ?? '', msg })
    setState('result')
    setTries((t) => t + 1)
    if (v === 'ok') setTimeout(() => onDone('ok'), 700)
  }

  const runWhisper = async (audio: Float32Array) => {
    if (!whisperReady()) {
      setWhisperMsg('Загружаю распознавание речи на устройство (≈80 МБ, только первый раз)…')
    } else setWhisperMsg('Распознаю…')
    const off = onWhisperProgress((p) => setWhisperMsg(p >= 100 ? 'Распознаю…' : `Загружаю распознавание речи: ${Math.round(p)}% (только первый раз)`))
    try {
      return await transcribe(audio)
    } finally {
      off()
      setWhisperMsg(null)
    }
  }

  const listen = async () => {
    setMicError(null)
    setLive('')
    setVerdict(null)
    try {
      await getMic()
    } catch (e) {
      setMicError(micErrorText(e as MicError))
      setChoiceMode(true)
      return
    }
    setState('listening')
    const mode = settings.recognizer === 'whisper' || sessionWhisper || !recognitionSupported() ? 'whisper' : 'browser'
    try {
      // запись идёт всегда — пригодится, если встроенное распознавание не сработает
      const recording = recordUtterance(setLevel)
      let alts: string[] = []
      if (mode === 'browser') {
        const r = await listenOnce(setLive)
        alts = r.alternatives
        if (!alts.length && settings.recognizer === 'auto' && r.error !== 'no-speech') sessionWhisper = true
        if (!alts.length && settings.recognizer === 'auto') {
          const audio = await recording
          if (audio) {
            setMicError('Встроенное распознавание браузера не ответило — распознаю на устройстве.')
            const text = await runWhisper(audio)
            if (text) {
              sessionWhisper = true
              alts = [text]
            }
          }
        } else {
          stopListening()
          void recording
        }
      } else {
        const audio = await recording
        if (audio) {
          const text = await runWhisper(audio)
          if (text) alts = [text]
        }
      }
      setLevel(0)
      if (!alts.length) {
        setMicError('Ничего не услышала. Нажми 🎤 и скажи фразу громче и ближе к микрофону.')
        setState('idle')
        return
      }
      setLive(alts[0])
      evaluate(alts)
    } catch (err) {
      setLevel(0)
      setMicError(`Ошибка распознавания: ${String(err).slice(0, 120)}`)
      setState('idle')
    }
  }

  const pickChoice = (c: string) => {
    if (c === target) {
      addPhraseTry(phrase.id, true)
      sfx.ok()
      setVerdict({ v: 'ok', heard: c })
      setState('result')
      setTimeout(() => onDone('ok'), 600)
    } else {
      addPhraseTry(phrase.id, false)
      addMistake(phrase.needsAmount ? 'amountSpoken' : 'phrase')
      sfx.error()
      setVerdict({ v: 'fail', heard: c, msg: 'Не то. Послушай правильный вариант.' })
      setState('result')
      setTries((t) => t + 1)
      setHint(true)
    }
  }

  const finished = verdict?.v === 'ok'

  return (
    <div className={compact ? 'space-y-2' : 'rounded-2xl bg-white border-2 border-brand/30 p-3 space-y-2.5'}>
      <div className="flex items-start gap-2">
        <span className="text-xl">🗣️</span>
        <div className="flex-1">
          <div className="font-semibold leading-tight">{phrase.task}</div>
          {phrase.needsAmount && amount !== undefined && (
            <div className="text-sm text-stone-500">Сумма: <b className="font-mono text-ink">{formatEuro(amount)}</b></div>
          )}
        </div>
        <button onClick={() => setHint((h) => !h)} className="text-xs text-sky-700 shrink-0 pt-0.5">{hint ? 'скрыть' : 'подсказка'}</button>
      </div>

      {hint && (
        <div className="rounded-lg bg-sky-50 px-3 py-2 text-sm">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <div className="font-semibold">{target}</div>
              <div className="text-stone-500">{targetRu}</div>
            </div>
            <button onClick={() => (amount === undefined && !fill ? playClip(cashierClipId(phrase.id), target) : speak(target, { rate: 0.85 }))} className="text-lg" aria-label="Послушать">🔊</button>
          </div>
          {phrase.tip && <div className="text-xs text-sky-800 mt-1">💡 {phrase.tip}</div>}
        </div>
      )}

      {!choiceMode ? (
        <div className={compact ? 'flex items-center gap-3' : 'flex flex-col items-center gap-1.5'}>
          <button
            onClick={listen}
            disabled={state === 'listening' || finished}
            className={`${compact ? 'w-14 h-14 text-2xl shrink-0' : 'w-20 h-20 text-4xl'} rounded-full text-white shadow-lg transition ${state === 'listening' ? 'bg-brand mic-live' : 'bg-brand active:scale-95'} disabled:opacity-60`}
            aria-label="Говорить"
          >
            🎤
          </button>
          <div className={`text-xs text-stone-500 min-h-4 ${compact ? 'text-left flex-1' : 'text-center'}`}>
            {state === 'listening' ? (live ? `«${live}»` : whisperMsg ?? 'Слушаю… говори по-немецки') : finished ? '' : 'Нажми и скажи фразу'}
            {state === 'listening' && (
              <div className="mt-1 h-1.5 w-24 rounded-full bg-stone-200 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="text-xs text-stone-500">Выбери, что ты скажешь:</div>
          {choices.map((c) => (
            <button key={c} disabled={finished} onClick={() => pickChoice(c)}
              className="w-full text-left rounded-xl border border-stone-300 px-3 py-2.5 active:bg-stone-100 font-medium">
              {c}
            </button>
          ))}
        </div>
      )}

      {micError && <Feedback kind="info">{micError}</Feedback>}

      {verdict && state === 'result' && (
        <Feedback kind={verdict.v}>
          {verdict.v === 'ok' && <>✅ Отлично! {!choiceMode && <span className="opacity-70">«{verdict.heard}»</span>}</>}
          {verdict.v === 'close' && (
            <>
              🟡 Почти. Услышала: «{verdict.heard}».<br />Лучше так: <b>{target}</b>
            </>
          )}
          {verdict.v === 'fail' && (
            <>
              ❌ {verdict.msg ?? <>Услышала: «{verdict.heard}».</>}
              <br />Правильно: <b>{target}</b>
            </>
          )}
        </Feedback>
      )}

      {!finished && (
        <div className="flex gap-2 justify-between text-sm">
          {canMic && (
            <button onClick={() => setChoiceMode((c) => !c)} className="text-sky-700">
              {choiceMode ? '🎤 Сказать голосом' : 'Не могу говорить — выбрать'}
            </button>
          )}
          {(tries > 0 || verdict?.v === 'close') && (
            <button
              onClick={() => {
                if (verdict?.v !== 'close') addMistake(phrase.needsAmount ? 'amountSpoken' : 'phrase')
                onDone(verdict?.v === 'close' ? 'close' : 'fail')
              }}
              className="ml-auto font-semibold text-brand"
            >
              Дальше →
            </button>
          )}
        </div>
      )}
    </div>
  )
}
