import type { ForcedScenario } from '../engine/customer'
import { TopBar } from '../components/ui'

export const SITUATIONS: { id: ForcedScenario; emoji: string; title: string; text: string }[] = [
  { id: 'tooLittle', emoji: '😬', title: 'Дал меньше, чем нужно', text: 'Покупатель кладёт 20 €, а с него 23,40. Касса покажет остаток — дождись, пока доложит, и посчитай заново.' },
  { id: 'claimsExact', emoji: '🤨', title: '«Passt genau, oder?»', text: 'Говорит «ровно», а одной монеты не хватает. Не верь на слово — посчитай.' },
  { id: 'coinPile', emoji: '🪙', title: 'Горсть мелочи', text: 'Платит кучей монет. Быстро и без ошибок посчитать.' },
  { id: 'coins', emoji: '➕', title: '«Warten Sie, ich hab noch 2 Cent!»', text: 'Доплачивает центы, чтобы сдача была круглой — иногда уже после ввода суммы.' },
  { id: 'shortCoins', emoji: '🫙', title: 'В кассе нет мелочи', text: 'Кончились монеты по 1–2 цента — реши, сколько центов попросить у покупателя.' },
  { id: 'wantsCoins', emoji: '🅿️', title: 'Сдачу только монетами', text: 'Покупателю нужна мелочь для парковки — сдача без купюр.' },
  { id: 'exchange', emoji: '🔁', title: 'Разменять 50 €', text: 'Покупатель просит разменять пятьдесят — дай ровно 50 € помельче.' },
  { id: 'split', emoji: '💳', title: 'Часть наличными, остальное картой', text: 'Посчитай, сколько списать с карты.' },
  { id: 'complaint', emoji: '😠', title: '«Вы мне недодали!»', text: 'Покупатель утверждает, что сдачи мало. Пересчитай и не поддавайся.' },
  { id: 'bigNote', emoji: '💶', title: 'Крупная купюра', text: 'Сотня или двести на маленькую покупку: проверить купюру и дать сдачу.' },
  { id: 'cashback', emoji: '🏧', title: 'Снять наличные', text: 'Оплата картой + выдача наличных из кассы.' },
  { id: 'declined', emoji: '❌', title: 'Карта отклонена', text: 'Покупатель переходит на наличные.' },
  { id: 'pfandbon', emoji: '🧾', title: 'Pfandbon', text: 'Чек за бутылки уменьшает сумму.' },
  { id: 'storno', emoji: '↩️', title: 'Сторно', text: 'Покупатель передумал — найти позицию.' },
  { id: 'age', emoji: '🍺', title: 'Проверка возраста', text: 'Алкоголь или сигареты: посчитать возраст по удостоверению.' },
  { id: 'ageMinor', emoji: '🚫', title: 'Несовершеннолетний', text: 'Возраст на самой границе — 16 или 18 лет.' },
  { id: 'plu', emoji: '🍌', title: 'Весовой товар и выпечка', text: 'Товар без штрихкода: весы и PLU-код.' },
]

export function Situations({ onBack, onPick }: { onBack: () => void; onPick: (id: ForcedScenario) => void }) {
  return (
    <div className="min-h-full pb-6">
      <TopBar title="Каверзные ситуации" onBack={onBack} />
      <div className="p-3 max-w-lg mx-auto space-y-2">
        {SITUATIONS.map((s) => (
          <button key={s.id} onClick={() => onPick(s.id)} className="w-full text-left bg-white rounded-2xl border border-stone-200 shadow-sm p-3 flex gap-3 active:bg-stone-50">
            <span className="text-3xl">{s.emoji}</span>
            <span>
              <span className="font-semibold block">{s.title}</span>
              <span className="text-sm text-stone-500">{s.text}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
