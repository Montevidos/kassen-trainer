import { denomLabel } from '../engine/money'

const NOTE_COLORS: Record<number, string> = {
  500: 'from-stone-300 to-stone-400 text-stone-800',
  1000: 'from-rose-300 to-rose-400 text-rose-900',
  2000: 'from-sky-300 to-sky-500 text-sky-950',
  5000: 'from-orange-300 to-orange-400 text-orange-950',
  10000: 'from-emerald-300 to-emerald-500 text-emerald-950',
  20000: 'from-yellow-200 to-amber-400 text-amber-950',
  50000: 'from-violet-300 to-violet-500 text-violet-950',
}

function coinStyle(d: number) {
  if (d <= 5) return 'bg-gradient-to-br from-orange-300 to-orange-700 text-orange-950' // медь
  if (d <= 50) return 'bg-gradient-to-br from-yellow-200 to-yellow-600 text-yellow-950' // «северное золото»
  if (d === 100) return 'bg-[radial-gradient(circle,#f5e17a_45%,#c9ccd1_47%)] text-stone-900' // золото в центре
  return 'bg-[radial-gradient(circle,#c9ccd1_45%,#f0d45c_47%)] text-stone-900' // 2 € — серебро в центре
}

const COIN_SIZE: Record<number, string> = {
  1: 'w-9 h-9 text-[10px]', 2: 'w-10 h-10 text-[10px]', 5: 'w-11 h-11 text-[11px]',
  10: 'w-10 h-10 text-[11px]', 20: 'w-11 h-11 text-[11px]', 50: 'w-12 h-12 text-xs',
  100: 'w-12 h-12 text-xs', 200: 'w-13 h-13 text-xs',
}

export function MoneyPiece({ d, small = false }: { d: number; small?: boolean }) {
  if (d >= 500) {
    return (
      <div
        className={`bg-gradient-to-br ${NOTE_COLORS[d]} ${small ? 'w-14 h-8 text-xs' : 'w-[72px] h-10 text-sm'} rounded-md shadow-sm border border-black/10 flex items-center justify-center font-bold shrink-0`}
      >
        {d / 100} €
      </div>
    )
  }
  return (
    <div className={`${coinStyle(d)} ${COIN_SIZE[d]} ${small ? 'scale-90' : ''} rounded-full shadow-sm border border-black/15 flex items-center justify-center font-bold shrink-0 leading-none`}>
      {denomLabel(d).replace(' ', ' ')}
    </div>
  )
}

/** Деньги, лежащие на прилавке (от покупателя). */
export function MoneyRow({ pieces, small }: { pieces: number[]; small?: boolean }) {
  const sorted = [...pieces].sort((a, b) => b - a)
  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      {sorted.map((d, i) => (
        <div key={i} className="pop" style={{ animationDelay: `${i * 60}ms` }}>
          <MoneyPiece d={d} small={small} />
        </div>
      ))}
    </div>
  )
}
