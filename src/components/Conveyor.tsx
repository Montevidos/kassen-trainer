import type { BasketItem } from '../engine/customer'
import { formatEuro } from '../engine/money'

export function Conveyor({ items, onTap, disabled }: { items: BasketItem[]; onTap: (it: BasketItem) => void; disabled?: boolean }) {
  return (
    <div className={`rounded-2xl bg-stone-800 p-2 ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      <div className="text-[11px] text-stone-300 px-1 pb-1 flex justify-between">
        <span>Лента — тапни товар, чтобы пробить</span>
        <span>{items.reduce((a, i) => a + i.qty, 0)} шт.</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 max-h-64 overflow-y-auto">
        {items.map((it) => (
          <button key={it.uid} onClick={() => onTap(it)}
            className="relative slide-in rounded-xl bg-white px-1.5 pt-2 pb-1.5 text-center active:scale-95 transition shadow">
            <div className="text-3xl leading-none">{it.product.emoji}</div>
            <div className="text-[11px] leading-tight mt-1 line-clamp-2 font-medium min-h-7">{it.product.de}</div>
            <div className="text-[10px] text-stone-500 mt-0.5">
              {it.product.id === 'pfandbon' ? formatEuro(it.product.price) : it.product.perKg ? 'на весы' : it.product.plu ? 'без штрихкода' : it.product.age ? `${it.product.age}+` : ' '}
            </div>
            {it.qty > 1 && (
              <span className="absolute -top-1.5 -right-1.5 bg-sun text-ink text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow">
                ×{it.qty}
              </span>
            )}
          </button>
        ))}
        {!items.length && <div className="col-span-3 text-center text-stone-400 text-sm py-6">Лента пуста — нажми «Summe»</div>}
      </div>
    </div>
  )
}
