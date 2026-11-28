import { useSettings } from '../store/storage'
import { getProgress } from '../store/progress'
import type { Route } from '../App'

const LEVELS = [
  { n: 1 as const, name: 'Lehrling', ru: 'Новичок', text: 'Мало товаров, подсказки, иногда покупатель даёт мало или платит мелочью' },
  { n: 2 as const, name: 'Kassiererin', ru: 'Кассир', text: 'Каждый третий покупатель с подвохом: «ровно», сдача монетами, часть картой, жалобы' },
  { n: 3 as const, name: 'Profi', ru: 'Профи', text: 'Каждый второй с подвохом, нет мелочи в кассе, крупные купюры, сторно' },
]

export function Home({ go }: { go: (r: Route) => void }) {
  const [s, set] = useSettings()
  const last = getProgress().shifts[0]
  const tile = (r: Route, emoji: string, title: string, sub: string) => (
    <button onClick={() => go(r)} className="bg-white rounded-2xl border border-stone-200 shadow-sm p-3 text-left active:bg-stone-50">
      <div className="text-3xl">{emoji}</div>
      <div className="font-semibold mt-1 leading-tight">{title}</div>
      <div className="text-xs text-stone-500 leading-snug mt-0.5">{sub}</div>
    </button>
  )
  return (
    <div className="min-h-full pb-8">
      <div className="safe-top bg-brand text-white">
        <div className="px-4 pt-5 pb-6 max-w-lg mx-auto">
          <div className="flex items-center gap-2">
            <span className="text-3xl">🛒</span>
            <div>
              <h1 className="text-2xl font-extrabold leading-none">Kassen-Trainer</h1>
              <div className="text-sm text-white/80">Тренажёр кассира · сдача и каверзные ситуации</div>
            </div>
          </div>
          {last && <div className="mt-3 text-sm bg-white/15 rounded-xl px-3 py-2">Последняя смена: <b>{last.score}%</b> · ошибок {last.mistakes}</div>}
        </div>
      </div>
      <div className="px-3 -mt-3 max-w-lg mx-auto space-y-3">
        <div className="bg-white rounded-2xl shadow border border-stone-200 p-3">
          <div className="text-xs font-semibold text-stone-500 mb-1.5">УРОВЕНЬ</div>
          <div className="grid grid-cols-3 gap-1.5">
            {LEVELS.map((l) => (
              <button key={l.n} onClick={() => set({ level: l.n })}
                className={`rounded-xl px-2 py-2 border text-center ${s.level === l.n ? 'bg-sun border-amber-400' : 'bg-stone-50 border-stone-200'}`}>
                <div className="font-bold text-sm">{l.name}</div>
                <div className="text-[11px] text-stone-600">{l.ru}</div>
              </button>
            ))}
          </div>
          <div className="text-xs text-stone-500 mt-1.5">{LEVELS[s.level - 1].text}</div>
          <button onClick={() => go({ name: 'shift' })} className="mt-3 w-full rounded-2xl bg-brand text-white py-4 text-xl font-bold shadow active:bg-brand-dark">
            ▶ Начать смену (3D-касса)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {tile({ name: 'change' }, '💶', 'Сдача-спринт', '10 расчётов на скорость')}
          {tile({ name: 'numbers' }, '🔢', 'Числа и суммы', 'Слышать и называть цены')}
          {tile({ name: 'phrases' }, '🗣️', 'Немецкий', 'Фразы кассы — по желанию')}
          {tile({ name: 'situations' }, '⚡', 'Каверзные ситуации', 'Дал мало, нет мелочи, «вы недодали»…')}
          {tile({ name: 'cheat' }, '📋', 'Шпаргалка', 'Фразы, правила, PLU')}
          {tile({ name: 'stats' }, '📈', 'Прогресс', 'Ошибки и рекорды')}
        </div>
        <button onClick={() => go({ name: 'settings' })} className="w-full text-center text-sm text-stone-600 py-2">⚙️ Настройки (микрофон, скорость речи, режим сдачи)</button>
      </div>
    </div>
  )
}
