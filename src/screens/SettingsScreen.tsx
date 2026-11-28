import { useState } from 'react'
import { useSettings } from '../store/storage'
import { getMic, micErrorText, watchLevel, type MicError } from '../speech/mic'
import { preloadWhisper, onWhisperProgress } from '../speech/whisper'
import { recognitionSupported } from '../speech/recognition'
import { speak, ttsSupported } from '../speech/tts'
import { Card, TopBar } from '../components/ui'

function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button onClick={() => onChange(!on)} className="w-full flex items-center gap-3 py-2.5 text-left">
      <span className="flex-1"><span className="block font-medium">{label}</span>{sub && <span className="block text-xs text-stone-500">{sub}</span>}</span>
      <span className={`w-12 h-7 rounded-full p-0.5 transition ${on ? 'bg-emerald-500' : 'bg-stone-300'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white shadow transition ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [s, set] = useSettings()
  const mic = recognitionSupported()
  return (
    <div className="min-h-full pb-8">
      <TopBar title="Настройки" onBack={onBack} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        <Card className="px-3 divide-y divide-stone-100">
          <Toggle on={s.mic} onChange={(v) => set({ mic: v })} label="Проверять речь микрофоном"
            sub="Если выключить — вместо речи выбираешь правильную фразу." />
          <Toggle on={s.sound} onChange={(v) => set({ sound: v })} label="Покупатели говорят вслух" sub={ttsSupported() ? undefined : 'Озвучка недоступна в этом браузере.'} />
          <Toggle on={s.showRu} onChange={(v) => set({ showRu: v })} label="Сразу показывать перевод" sub="Если выключить — перевод по нажатию." />
          <Toggle on={s.changeMode === 'mental'} onChange={(v) => set({ changeMode: v ? 'mental' : 'realistic' })} label="Считать сдачу в уме"
            sub="Касса не показывает сдачу — посчитай сама. Выключено = как на настоящей кассе." />
        </Card>
        <MicCard recognizer={s.recognizer} browserOk={mic} onRecognizer={(r) => set({ recognizer: r })} />
        <Card className="p-3">
          <div className="font-medium mb-1">Скорость речи покупателей</div>
          <input type="range" min={0.6} max={1.3} step={0.05} value={s.rate} onChange={(e) => set({ rate: +e.target.value })} className="w-full accent-brand" />
          <div className="flex justify-between text-xs text-stone-500"><span>медленно</span><button className="text-sky-700" onClick={() => speak('Hallo! Das macht zwölf Euro fünfzig.', { rate: s.rate })}>🔊 проверить</button><span>быстро</span></div>
        </Card>
        <Card className="p-3 text-sm text-stone-600 space-y-1">
          <p>🎤 Если микрофон «не слушает»: нажми «Проверить микрофон». Полоска не прыгает — значит, Chrome или macOS не дают доступ (подсказка появится). Полоска прыгает, а фраза не распознаётся — выбери «На устройстве».</p>
          <p>📱 Добавь сайт на главный экран: Safari → «Поделиться» → «На экран Домой»; Chrome → ⋮ → «Добавить на гл. экран».</p>
        </Card>
      </div>
    </div>
  )
}

function MicCard({ recognizer, browserOk, onRecognizer }: { recognizer: 'auto' | 'browser' | 'whisper'; browserOk: boolean; onRecognizer: (r: 'auto' | 'browser' | 'whisper') => void }) {
  const [level, setLevel] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [dl, setDl] = useState<number | null>(null)
  const test = async () => {
    setErr(null)
    try {
      await getMic()
      const stop = await watchLevel(setLevel)
      setTimeout(() => { stop(); setLevel(null) }, 6000)
    } catch (e) {
      setErr(micErrorText(e as MicError))
    }
  }
  const download = () => {
    setDl(0)
    onWhisperProgress((p) => setDl(p))
    preloadWhisper()
  }
  const opts: { v: 'auto' | 'browser' | 'whisper'; t: string }[] = [
    { v: 'auto', t: 'Авто' }, { v: 'browser', t: 'Браузер' }, { v: 'whisper', t: 'На устройстве' },
  ]
  return (
    <Card className="p-3 space-y-2">
      <div className="font-medium">Микрофон и распознавание речи</div>
      <div className="grid grid-cols-3 gap-1">
        {opts.map((o) => (
          <button key={o.v} onClick={() => onRecognizer(o.v)}
            className={`rounded-lg py-2 text-sm font-semibold border ${recognizer === o.v ? 'bg-sun border-amber-400' : 'bg-stone-50 border-stone-200'}`}>{o.t}</button>
        ))}
      </div>
      <p className="text-xs text-stone-500">
        «Авто» — встроенное распознавание браузера{browserOk ? '' : ' (в этом браузере его нет)'}, а если оно не отвечает — Whisper прямо на телефоне.
        «На устройстве» — всегда Whisper: работает без интернета после первой загрузки (≈80 МБ), но думает 1–3 секунды.
      </p>
      <div className="flex gap-2">
        <button onClick={test} className="flex-1 rounded-lg bg-stone-100 py-2 text-sm font-semibold">🎤 Проверить микрофон</button>
        <button onClick={download} disabled={dl !== null} className="flex-1 rounded-lg bg-stone-100 py-2 text-sm font-semibold disabled:opacity-60">
          {dl === null ? '⬇️ Скачать Whisper' : dl >= 100 ? '✓ Whisper готов' : `Загрузка ${Math.round(dl)}%`}
        </button>
      </div>
      {level !== null && (
        <div>
          <div className="text-xs text-stone-500 mb-1">Скажи что-нибудь — полоска должна прыгать:</div>
          <div className="h-3 rounded-full bg-stone-200 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${Math.round(level * 100)}%` }} /></div>
        </div>
      )}
      {err && <div className="text-sm text-red-700 bg-red-50 rounded-lg p-2">{err}</div>}
    </Card>
  )
}
