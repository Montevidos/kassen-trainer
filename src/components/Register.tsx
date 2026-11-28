import { useEffect, useRef } from 'react'
import { formatEuro } from '../engine/money'

export interface RegLine {
  id: string
  label: string
  qty: number
  price: number // итого за строку, центы (может быть отрицательной)
  kind: 'item' | 'pfand' | 'pfandbon' | 'tuete' | 'cashback' | 'payback'
  itemUid?: string
  voided?: boolean
  note?: string
}

export const linesTotal = (lines: RegLine[]) => lines.filter((l) => !l.voided).reduce((a, l) => a + l.price, 0)

export function RegisterDisplay({ lines, footer, compact }: { lines: RegLine[]; footer?: { label: string; value: string; big?: boolean }[]; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' })
  }, [lines.length])
  const total = linesTotal(lines)
  return (
    <div className="lcd rounded-2xl p-2.5 shadow-inner border-4 border-stone-700">
      <div ref={ref} className={`${compact ? 'h-20' : 'h-28'} overflow-y-auto text-[13px] leading-snug pr-1`}>
        {lines.length === 0 && <div className="opacity-50">Kasse bereit…</div>}
        {lines.map((l) => (
          <div key={l.id} className={`flex gap-2 ${l.voided ? 'line-through opacity-40' : ''} ${l.kind === 'pfand' ? 'opacity-70 pl-3' : ''}`}>
            <span className="flex-1 truncate">
              {l.qty > 1 ? `${l.qty} × ` : ''}
              {l.label}
              {l.note ? <span className="opacity-60"> {l.note}</span> : null}
            </span>
            <span className="tabular-nums">{l.kind === 'payback' ? '✓' : formatEuro(l.price, false)}</span>
          </div>
        ))}
      </div>
      <div className="border-t border-lcd-text/30 mt-1.5 pt-1.5 space-y-0.5">
        <div className="flex justify-between text-lg font-bold">
          <span>SUMME</span>
          <span className="tabular-nums">{formatEuro(total)}</span>
        </div>
        {footer?.map((f) => (
          <div key={f.label} className={`flex justify-between ${f.big ? 'text-xl font-bold text-sun' : 'text-sm'}`}>
            <span>{f.label}</span>
            <span className="tabular-nums">{f.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
