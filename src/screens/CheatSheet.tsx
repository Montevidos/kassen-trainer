import { CASHIER } from '../data/phrases'
import { PLU_LIST } from '../data/products'
import { speak } from '../speech/tts'
import { Card, TopBar } from '../components/ui'
import { euroToGerman } from '../engine/germanNumbers'
import { formatEuro } from '../engine/money'

const ORDER = ['greet', 'payback', 'total', 'barOderKarte', 'karteBitte', 'rueckgeld', 'passt', 'bon', 'bye', 'ausweis', 'verweigern', 'storno', 'abgelehnt', 'abheben', 'tuete', 'kleingeld', 'pruefen', 'wo', 'moment', 'vergessen']
const NUM_EXAMPLES = [47, 250, 1299, 2147, 7565, 10000]

export function CheatSheet({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-full pb-8">
      <TopBar title="Шпаргалка" onBack={onBack} />
      <div className="p-3 max-w-lg mx-auto space-y-3">
        <Card className="p-3">
          <div className="font-bold mb-2">Порядок на кассе</div>
          <ol className="text-sm space-y-1 list-decimal pl-5">
            <li>Поздороваться — <i>Hallo / Guten Tag</i></li>
            <li>Спросить Payback — <i>Haben Sie eine Payback-Karte?</i></li>
            <li>Пробить всё, пакет, Pfandbon, проверить возраст</li>
            <li>Назвать сумму — <i>Das macht …</i></li>
            <li>Спросить способ оплаты — <i>Bar oder mit Karte?</i></li>
            <li>Ввести полученные деньги, отдать сдачу и назвать её</li>
            <li>Предложить чек — <i>Möchten Sie den Bon?</i></li>
            <li>Попрощаться — <i>Schönen Tag noch!</i></li>
          </ol>
        </Card>

        <Card className="p-3">
          <div className="font-bold mb-2">Фразы</div>
          <div className="divide-y divide-stone-100">
            {ORDER.map((id) => {
              const p = CASHIER[id]
              const de = p.de.replace('{amount}', 'zwölf Euro fünfzig').replace('{aisle}', 'Gang drei')
              return (
                <button key={id} onClick={() => speak(de, { rate: 0.85 })} className="w-full text-left py-2 flex gap-2 active:bg-stone-50">
                  <span className="flex-1">
                    <span className="block font-semibold">{de}</span>
                    <span className="block text-sm text-stone-500">{p.ru.replace('{amountRu}', '12,50 €')}</span>
                  </span>
                  <span>🔊</span>
                </button>
              )
            })}
          </div>
        </Card>

        <Card className="p-3">
          <div className="font-bold mb-2">Числа</div>
          <div className="text-sm space-y-1">
            {NUM_EXAMPLES.map((c) => (
              <button key={c} onClick={() => speak(euroToGerman(c), { rate: 0.85 })} className="w-full flex justify-between text-left">
                <b className="font-mono">{formatEuro(c)}</b><span className="text-stone-600">{euroToGerman(c)} 🔊</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-stone-500 mt-2">Ein Fünfer = 5 €, ein Zehner = 10 €, ein Zwanziger = 20 €, ein Fünfziger = 50 €, ein Hunderter = 100 €.</p>
        </Card>

        <Card className="p-3 text-sm space-y-1">
          <div className="font-bold mb-1">Правила</div>
          <p>🍺 Пиво, вино, шампанское — <b>с 16 лет</b>. 🍸 Крепкий алкоголь, 🚬 сигареты — <b>с 18 лет</b>. Если покупатель выглядит моложе ~25 — спроси удостоверение.</p>
          <p>🧾 Pfandbon уменьшает сумму покупки. Бутылки с залогом: одноразовые +0,25 €, стеклянные пивные +0,08 €.</p>
          <p>↩️ Сторно делает старшая смены (Kollegin/Marktleitung) со своим ключом.</p>
          <p>🏧 Наличные можно снять только при оплате картой.</p>
          <p>💶 Купюры от 100 € проверяй: водяной знак, голограмма, на ощупь.</p>
          <p>🪙 Сдачу отдавай крупными купюрами и монетами — так быстрее и в кассе остаётся мелочь.</p>
        </Card>

        <Card className="p-3">
          <div className="font-bold mb-1">PLU-коды в тренажёре</div>
          <p className="text-xs text-stone-500 mb-2">Коды условные — в магазине будут свои.</p>
          <div className="grid grid-cols-2 gap-x-3 text-sm">
            {PLU_LIST.map((x) => <div key={x.id} className="flex justify-between"><span>{x.emoji} {x.de}</span><b className="font-mono">{x.plu}</b></div>)}
          </div>
        </Card>
      </div>
    </div>
  )
}
