import { useSettings } from '../store/storage'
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
          <Toggle on={s.mic && mic} onChange={(v) => set({ mic: v })} label="Проверять речь микрофоном"
            sub={mic ? 'Если выключить — вместо речи выбираешь правильную фразу.' : 'Этот браузер не умеет распознавать речь. Попробуй Chrome (Android) или Safari (iPhone).'} />
          <Toggle on={s.sound} onChange={(v) => set({ sound: v })} label="Покупатели говорят вслух" sub={ttsSupported() ? undefined : 'Озвучка недоступна в этом браузере.'} />
          <Toggle on={s.showRu} onChange={(v) => set({ showRu: v })} label="Сразу показывать перевод" sub="Если выключить — перевод по нажатию." />
          <Toggle on={s.changeMode === 'mental'} onChange={(v) => set({ changeMode: v ? 'mental' : 'realistic' })} label="Считать сдачу в уме"
            sub="Касса не показывает сдачу — посчитай сама. Выключено = как на настоящей кассе." />
        </Card>
        <Card className="p-3">
          <div className="font-medium mb-1">Скорость речи покупателей</div>
          <input type="range" min={0.6} max={1.3} step={0.05} value={s.rate} onChange={(e) => set({ rate: +e.target.value })} className="w-full accent-brand" />
          <div className="flex justify-between text-xs text-stone-500"><span>медленно</span><button className="text-sky-700" onClick={() => speak('Hallo! Das macht zwölf Euro fünfzig.', { rate: s.rate })}>🔊 проверить</button><span>быстро</span></div>
        </Card>
        <Card className="p-3 text-sm text-stone-600 space-y-1">
          <p>🎤 Распознавание речи работает через интернет (сервис браузера). Если не слышит — проверь, что сайту разрешён микрофон.</p>
          <p>📱 Добавь сайт на главный экран: Safari → «Поделиться» → «На экран Домой»; Chrome → ⋮ → «Добавить на гл. экран».</p>
        </Card>
      </div>
    </div>
  )
}
