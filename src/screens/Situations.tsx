import type { ForcedScenario } from '../engine/customer'
import { TopBar } from '../components/ui'

export const SITUATIONS: { id: ForcedScenario; emoji: string; title: string; text: string }[] = [
  { id: 'shortCoins', emoji: '🫙', title: 'В кассе нет мелочи', text: 'Закончились монеты по 1–2 цента — попроси у покупателя пару центов, чтобы собрать сдачу.' },
  { id: 'coins', emoji: '🪙', title: '«Warten Sie, ich hab noch 2 Cent!»', text: 'Покупатель докладывает мелочь, чтобы сдача была круглой — иногда уже после ввода суммы.' },
  { id: 'bigNote', emoji: '💶', title: 'Крупная купюра', text: 'Сотня или двести евро на маленькую покупку: проверить купюру и правильно дать сдачу.' },
  { id: 'age', emoji: '🍺', title: 'Проверка возраста', text: 'Алкоголь или сигареты: спросить удостоверение и посчитать возраст.' },
  { id: 'ageMinor', emoji: '🚫', title: 'Несовершеннолетний', text: 'Покупателю не хватает лет — вежливо отказать.' },
  { id: 'storno', emoji: '↩️', title: 'Сторно', text: 'Покупатель передумал: найти позицию и позвать коллегу.' },
  { id: 'pfandbon', emoji: '🧾', title: 'Pfandbon', text: 'Чек за сданные бутылки вычитается из суммы.' },
  { id: 'cashback', emoji: '🏧', title: 'Снять наличные', text: 'Оплата картой + выдача наличных из кассы.' },
  { id: 'declined', emoji: '❌', title: 'Карта отклонена', text: 'Сообщить покупателю и принять наличные.' },
  { id: 'plu', emoji: '🍌', title: 'Весовой товар и выпечка', text: 'Товар без штрихкода: весы и PLU-код.' },
  { id: 'wo', emoji: '🗺️', title: '«Wo finde ich …?»', text: 'Покупатель спрашивает, где найти товар.' },
  { id: 'forgot', emoji: '👛', title: 'Забыл кошелёк', text: 'Успокоить покупателя.' },
]

export function Situations({ onBack, onPick }: { onBack: () => void; onPick: (id: ForcedScenario) => void }) {
  return (
    <div className="min-h-full pb-6">
      <TopBar title="Сложные ситуации" onBack={onBack} />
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
