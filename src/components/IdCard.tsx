export function IdCard({ name, birth }: { name: string; birth: Date }) {
  const fmt = (d: Date) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const [first, ...rest] = name.replace(/^(Frau|Herr) /, '').split(' ')
  return (
    <div className="pop rounded-xl p-3 shadow-md border border-stone-300 bg-gradient-to-br from-emerald-50 via-sky-50 to-rose-50 max-w-xs mx-auto">
      <div className="text-[10px] tracking-widest font-bold text-stone-600 mb-2">AUSWEIS · MUSTER (тренировка)</div>
      <div className="flex gap-3">
        <div className="w-16 h-20 rounded bg-stone-200 flex items-center justify-center text-4xl">👤</div>
        <div className="text-sm space-y-1">
          <div><span className="text-[10px] text-stone-500 block leading-none">Name</span><b>{rest.length ? rest.join(' ') : first}</b></div>
          <div><span className="text-[10px] text-stone-500 block leading-none">Vorname</span>{rest.length ? first : '—'}</div>
          <div><span className="text-[10px] text-stone-500 block leading-none">Geburtsdatum</span><b className="font-mono text-base">{fmt(birth)}</b></div>
        </div>
      </div>
      <div className="text-xs text-stone-600 mt-2 text-right">Heute: <b className="font-mono">{fmt(new Date())}</b></div>
    </div>
  )
}
