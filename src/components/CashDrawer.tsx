import { useState } from 'react'
import { DRAWER_DENOMS, formatEuro, sum } from '../engine/money'
import { MoneyPiece } from './Money'
import { sfx } from '../speech/sfx'

interface Props {
  onGive: (pieces: number[]) => void
  showTraySum?: boolean
  giveLabel?: string
  empty?: number[] // номиналы, которых в кассе нет
}

/** Кассовый ящик: тап по ячейке — взять купюру/монету, тап по лотку — вернуть. */
export function CashDrawer({ onGive, showTraySum = false, giveLabel = 'Отдать сдачу', empty = [] }: Props) {
  const [tray, setTray] = useState<number[]>([])
  const take = (d: number) => {
    d >= 500 ? sfx.key() : sfx.coin()
    setTray((t) => [...t, d])
  }
  const putBack = (i: number) => setTray((t) => t.filter((_, j) => j !== i))
  const notes = DRAWER_DENOMS.filter((d) => d >= 500)
  const coins = DRAWER_DENOMS.filter((d) => d < 500)
  return (
    <div className="rounded-2xl bg-stone-700 p-2.5 text-white">
      <div className="grid grid-cols-4 gap-1.5 mb-1.5">
        {notes.map((d) => (
          <button key={d} onClick={() => take(d)} className="rounded-lg bg-stone-600 py-2 flex justify-center active:bg-stone-500">
            <MoneyPiece d={d} small />
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {coins.map((d) => (
          <button key={d} onClick={() => take(d)} disabled={empty.includes(d)} className="relative rounded-lg bg-stone-600 py-1.5 flex justify-center active:bg-stone-500 disabled:bg-stone-800">
            {empty.includes(d) ? <span className="text-xs text-stone-400 py-3">{d} ct · leer</span> : <MoneyPiece d={d} small />}
          </button>
        ))}
      </div>
      <div className="mt-2 rounded-lg bg-stone-800 p-2 min-h-14">
        <div className="flex justify-between text-xs text-stone-300 mb-1">
          <span>Лоток (тапни монету, чтобы вернуть)</span>
          {showTraySum && <span className="font-mono">{formatEuro(sum(tray))}</span>}
        </div>
        <div className="flex flex-wrap gap-1">
          {[...tray].map((d, i) => (
            <button key={i} onClick={() => putBack(i)} className="pop">
              <MoneyPiece d={d} small />
            </button>
          ))}
          {!tray.length && <span className="text-stone-400 text-sm py-2">пусто</span>}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 mt-2">
        <button onClick={() => setTray([])} className="rounded-lg bg-stone-500 py-3 font-semibold active:bg-stone-400">Сбросить</button>
        <button
          onClick={() => { onGive(tray); setTray([]) }}
          className="col-span-2 rounded-lg bg-emerald-500 py-3 font-bold active:bg-emerald-600"
        >
          {giveLabel}
        </button>
      </div>
    </div>
  )
}
