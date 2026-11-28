import { useState } from 'react'
import { formatEuro } from '../engine/money'
import { sfx } from '../speech/sfx'

interface Props {
  label: string // что вводим: «Gegeben», «PLU», «Menge»
  confirm: string
  onConfirm: (value: number) => void
  mode?: 'cents' | 'int'
  quick?: number[] // быстрые клавиши купюр (в центах)
  disabled?: boolean
}

/** Клавиатура кассы. В режиме cents цифры заполняют сумму справа: 5-0-0-0 → 50,00. */
export function Keypad({ label, confirm, onConfirm, mode = 'cents', quick, disabled }: Props) {
  const [digits, setDigits] = useState('')
  const value = parseInt(digits || '0', 10)
  const press = (k: string) => {
    sfx.key()
    if (k === 'C') return setDigits('')
    if (k === '⌫') return setDigits((d) => d.slice(0, -1))
    setDigits((d) => (d + k).replace(/^0+/, '').slice(0, mode === 'cents' ? 7 : 4))
  }
  const display = mode === 'cents' ? formatEuro(value) : digits || '0'
  return (
    <div className={`rounded-2xl bg-stone-800 p-2.5 ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      <div className="lcd rounded-lg px-3 py-2 flex justify-between items-baseline mb-2">
        <span className="text-xs opacity-70">{label}</span>
        <span className="text-2xl tabular-nums">{display}</span>
      </div>
      {quick && (
        <div className="grid grid-cols-5 gap-1.5 mb-1.5">
          {quick.map((q) => (
            <button key={q} onClick={() => { sfx.key(); setDigits(String(q)) }}
              className="rounded-lg bg-sky-200 text-sky-950 py-2 text-sm font-bold active:bg-sky-300">
              {q / 100} €
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-4 gap-1.5">
        {['7', '8', '9', 'C', '4', '5', '6', '⌫', '1', '2', '3', '00'].map((k) => (
          <button key={k} onClick={() => press(k)}
            className={`rounded-lg py-3 text-xl font-semibold active:scale-95 transition ${k === 'C' ? 'bg-red-300 text-red-950' : k === '⌫' ? 'bg-stone-400 text-stone-900' : 'bg-stone-100 text-stone-900'}`}>
            {k}
          </button>
        ))}
        <button onClick={() => press('0')} className="rounded-lg py-3 text-xl font-semibold bg-stone-100 text-stone-900 col-span-1 active:scale-95">0</button>
        <button
          onClick={() => { onConfirm(value); setDigits('') }}
          className="col-span-3 rounded-lg py-3 text-lg font-bold bg-emerald-500 text-white active:bg-emerald-600"
        >
          {confirm}
        </button>
      </div>
    </div>
  )
}
