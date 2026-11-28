import type { ReactNode } from 'react'

export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="safe-top bg-brand text-white sticky top-0 z-20 shadow">
      <div className="flex items-center gap-2 px-3 h-12">
        {onBack && (
          <button onClick={onBack} className="text-2xl w-9 h-9 -ml-1 rounded-full active:bg-white/20" aria-label="Назад">
            ‹
          </button>
        )}
        <h1 className="font-bold text-lg flex-1 truncate">{title}</h1>
        {right}
      </div>
    </div>
  )
}

export function Btn({ children, onClick, variant = 'primary', className = '', disabled }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'sun'; className?: string; disabled?: boolean
}) {
  const v = {
    primary: 'bg-brand text-white active:bg-brand-dark',
    secondary: 'bg-white text-ink border border-stone-300 active:bg-stone-100',
    ghost: 'text-brand active:bg-red-50',
    sun: 'bg-sun text-ink active:brightness-95',
  }[variant]
  return (
    <button disabled={disabled} onClick={onClick} className={`rounded-xl px-4 py-3 font-semibold transition active:scale-[.98] disabled:opacity-40 ${v} ${className}`}>
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl shadow-sm border border-stone-200 ${className}`}>{children}</div>
}

export function Feedback({ kind, children }: { kind: 'ok' | 'close' | 'fail' | 'info'; children: ReactNode }) {
  const c = {
    ok: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    close: 'bg-amber-50 border-amber-300 text-amber-900',
    fail: 'bg-red-50 border-red-300 text-red-900 shake',
    info: 'bg-sky-50 border-sky-200 text-sky-900',
  }[kind]
  return <div className={`rounded-xl border px-3 py-2 text-sm ${c}`}>{children}</div>
}
