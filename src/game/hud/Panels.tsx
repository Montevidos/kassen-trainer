import { useState } from 'react'
import { useCheckout } from '../checkoutStore'
import { PLU_LIST } from '../../data/products'
import { Keypad } from '../../components/Keypad'
import { MoneyRow } from '../../components/Money'
import { IdCard } from '../../components/IdCard'
import { Btn, Feedback } from '../../components/ui'
import { describePieces, formatEuro, sum } from '../../engine/money'
import { getSettings } from '../../store/storage'
import { playClip } from '../../speech/voice'

const panel = 'rounded-2xl bg-white/95 backdrop-blur shadow-xl border border-stone-200 p-2.5 space-y-2 max-h-[46vh] overflow-y-auto'

// ---------- реплика покупателя ----------
export function DialogueBubble() {
  const said = useCheckout((s) => s.said)
  const c = useCheckout((s) => s.customer)
  const [ru, setRu] = useState(true)
  if (!said || !c) return null
  return (
    <div key={said.clip + said.de} className="pointer-events-auto slide-in flex gap-2 items-start bg-white/92 backdrop-blur rounded-2xl shadow-lg border border-stone-200 px-3 py-2">
      <div className="text-2xl leading-none pt-0.5">{said.who === 'colleague' ? '👩‍💼' : c.persona.emoji}</div>
      <div className="flex-1 min-w-0" onClick={() => setRu((x) => !x)}>
        <div className="text-[10px] text-stone-500">{said.who === 'colleague' ? 'Kollegin' : c.persona.name}</div>
        <div className="font-semibold leading-snug">{said.de}</div>
        {ru && getSettings().showRu && <div className="text-xs text-stone-500">{said.ru}</div>}
      </div>
      <button onClick={() => playClip(said.clip, said.de, { pitch: c.persona.pitch, voiceIndex: c.persona.voiceIndex })}
        className="text-xl w-9 h-9 rounded-full active:bg-stone-100" aria-label="Повторить">🔊</button>
    </div>
  )
}

// ---------- мини-чек ----------
export function ReceiptChip() {
  const lines = useCheckout((s) => s.lines)
  const due = useCheckout((s) => s.amountDue)()
  const entered = useCheckout((s) => s.entered)
  const changeOk = useCheckout((s) => s.changeOk)
  const [open, setOpen] = useState(false)
  const mental = getSettings().changeMode === 'mental' && !changeOk
  return (
    <button onClick={() => setOpen((o) => !o)} className="pointer-events-auto lcd rounded-xl px-2.5 py-1.5 text-right shadow-lg min-w-28">
      {open && (
        <div className="text-[11px] text-left max-h-40 overflow-y-auto mb-1 w-52">
          {lines.map((l) => (
            <div key={l.id} className={`flex justify-between gap-2 ${l.voided ? 'line-through opacity-40' : ''}`}>
              <span className="truncate">{l.qty > 1 ? `${l.qty}× ` : ''}{l.label}</span>
              <span>{l.kind === 'payback' ? '✓' : formatEuro(l.price, false)}</span>
            </div>
          ))}
          {!lines.length && <div className="opacity-60">пусто</div>}
        </div>
      )}
      <div className="text-[10px] opacity-70 leading-none">SUMME {open ? '▴' : '▾'}</div>
      <div className="text-lg font-bold leading-tight">{formatEuro(due)}</div>
      {entered !== null && (
        <div className={`text-[11px] leading-tight ${entered < due ? 'text-red-300' : 'text-sun'}`}>
          {entered < due ? `Rest ${formatEuro(due - entered)}` : `Rückgeld ${mental ? '???' : formatEuro(entered - due)}`}
        </div>
      )}
    </button>
  )
}

// ---------- нижняя панель по шагам ----------
export function BottomPanel() {
  const s = useCheckout()
  const c = s.customer
  const level = s.level
  const hint = level === 1
  if (!c) return null
  const fb = s.feedback && <Feedback kind={s.feedback.kind}>{s.feedback.text}</Feedback>
  const warn = s.warn && <Feedback kind="fail">{s.warn}</Feedback>

  switch (s.step) {
    case 'arrive':
      return <div className={`${panel} text-center text-sm text-stone-600`}>🚶 Подходит покупатель…</div>
    case 'bye':
      return <div className={`${panel} text-center text-sm text-stone-600`}>{fb}<div>👋 Покупатель уходит…</div></div>
    case 'paybackReply':
      return (
        <div className={panel}>
          <Feedback kind="info">Покупатель показывает {c.payback === 'app' ? 'Payback в телефоне' : 'карту Payback'} — тапни её в его руке или кнопку.</Feedback>
          <Btn className="w-full" variant="sun" onClick={s.scanPayback}>{c.payback === 'app' ? '📱 Сканировать QR-код' : '💳 Сканировать Payback'}</Btn>
        </div>
      )
    case 'scan':
      if (s.pluFor) {
        return (
          <div className={panel}>
            {warn}
            <Feedback kind="info">
              <b>{s.pluFor.product.emoji} {s.pluFor.product.de}</b> — без штрихкода.
              {s.pluFor.weightG && <> Весы: <b className="font-mono">{(s.pluFor.weightG / 1000).toLocaleString('de-DE', { minimumFractionDigits: 3 })} kg</b>.</>}
              {' '}Введи PLU{hint && <> (<b>{s.pluFor.product.plu}</b>)</>}.
            </Feedback>
            <details className="text-sm bg-stone-50 rounded-xl px-3 py-1.5" open={level <= 2}>
              <summary className="font-semibold">Шпаргалка PLU</summary>
              <div className="grid grid-cols-2 gap-x-3 mt-1">
                {PLU_LIST.map((x) => <div key={x.id} className="flex justify-between"><span>{x.emoji} {x.de}</span><b className="font-mono">{x.plu}</b></div>)}
              </div>
            </details>
            <Keypad label="PLU" mode="int" confirm="Ввести код" onConfirm={s.enterPlu} />
            <Btn variant="ghost" className="w-full py-2" onClick={s.cancelPlu}>Отмена</Btn>
          </div>
        )
      }
      return (
        <div className={panel}>
          {warn}
          {c.wantsTuete && !s.lines.some((l) => l.kind === 'tuete') && <div className="text-xs bg-sun/40 rounded-lg px-2.5 py-1.5">🛍️ Покупатель просил пакет</div>}
          <div className="text-xs text-stone-500 text-center">
            {s.belt.length ? `Тапай товары на ленте — они проедут через сканер (${s.belt.reduce((a, b) => a + b.qty, 0)} шт.)` : 'Лента пуста — нажми SUMME'}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <button onClick={s.addTuete} className="rounded-xl bg-white border border-stone-300 py-2.5 text-sm font-semibold active:bg-stone-100">🛍️ Tüte</button>
            <button onClick={s.cycleMult} className={`rounded-xl border py-2.5 text-sm font-semibold ${s.mult > 1 ? 'bg-sun border-amber-400' : 'bg-white border-stone-300'}`}>× {s.mult}</button>
            <button onClick={s.pressSumme} className="col-span-2 rounded-xl bg-emerald-600 text-white py-2.5 font-bold active:bg-emerald-700">SUMME</button>
          </div>
        </div>
      )
    case 'ageDecide': {
      const need = Math.max(...c.items.filter((i) => i.product.age).map((i) => i.product.age!))
      return (
        <div className={panel}>
          <Feedback kind="info">{s.pendingAge?.product.emoji} <b>{s.pendingAge?.product.de}</b> — только с <b>{need} лет</b>. Покупатель выглядит молодо и показывает удостоверение.</Feedback>
          <IdCard name={c.persona.name} birth={c.birth!} />
          {fb ?? (
            <div className="grid grid-cols-2 gap-2">
              <Btn onClick={() => s.ageDecide(true)} className="bg-emerald-600!">✅ Можно</Btn>
              <Btn onClick={() => s.ageDecide(false)}>⛔ Нельзя</Btn>
            </div>
          )}
          {hint && !s.feedback && <div className="text-[11px] text-stone-500 text-center">Посчитай: сколько полных лет исполнилось к сегодняшнему дню?</div>}
        </div>
      )
    }
    case 'storno':
      return (
        <div className={panel}>
          {warn}
          {fb}
          {!s.feedback && <div className="text-sm font-semibold">Покупатель передумал. Какую позицию отменить? Товар подсвечен в зоне упаковки.</div>}
          {!s.feedback && s.lines.filter((l) => l.kind === 'item' && !l.voided).map((l) => (
            <button key={l.id} onClick={() => s.stornoPick(l.id)} className="w-full flex justify-between rounded-xl bg-white border border-stone-300 px-3 py-2 text-left active:bg-stone-100">
              <span>{l.qty > 1 ? `${l.qty} × ` : ''}{l.label}</span><span className="font-mono">{formatEuro(l.price)}</span>
            </button>
          ))}
        </div>
      )
    case 'cashbackEnter':
      return (
        <div className={panel}>
          {warn}
          <Feedback kind="info">Покупатель хочет снять наличные. Сколько? Послушай ещё раз 🔊 и введи сумму.</Feedback>
          <Keypad label="Auszahlung" confirm="Добавить выдачу" quick={[2000, 5000, 10000, 15000, 20000]} onConfirm={s.enterCashback} />
        </div>
      )
    case 'terminal':
      return (
        <div className={`${panel} text-center`}>
          <div className="text-3xl">💳</div>
          <div className="lcd rounded-lg py-2 text-lg">{formatEuro(s.terminalAmount)}</div>
          <div className="text-sm mt-1">{s.terminalMsg}</div>
        </div>
      )
    case 'cash': {
      const big = s.counter.some((d) => d >= 10000)
      const fresh = sum(s.counter) - s.tendered
      return (
        <div className={panel}>
          {warn}
          {fb}
          {s.trick.kind === 'wantsCoins' && <div className="text-xs bg-sun/40 rounded-lg px-2.5 py-1.5">🪙 Покупатель просит сдачу <b>только монетами</b></div>}
          <div className="rounded-xl bg-amber-100 border border-amber-300 p-2">
            <div className="text-xs text-amber-900 mb-1">{s.tendered ? 'Покупатель доложил:' : 'На столе от покупателя:'}</div>
            {fresh > 0 ? <MoneyRow pieces={s.tendered ? s.counter.slice(-Math.max(1, s.counter.length - countEntered(s.counter, s.tendered))) : s.counter} small /> : <div className="text-sm text-amber-800">…покупатель достаёт деньги</div>}
            {big && level >= 2 && (
              <button onClick={s.checkNote} disabled={s.noteChecked} className="mt-2 w-full rounded-lg bg-white border border-amber-400 py-2 text-sm font-semibold disabled:opacity-60">
                {s.noteChecked ? '✓ Купюра настоящая' : '🔍 Проверить купюру'}
              </button>
            )}
          </div>
          {s.counter.length > 0 && <Keypad label="BAR gegeben" confirm="BAR ⏎" quick={[500, 1000, 2000, 5000, 10000]} onConfirm={s.enterGiven} />}
          {s.counter.length > 0 && <div className="text-[11px] text-stone-500">Посчитай деньги и введи сумму: цифры заполняются справа (2-0-0-2 → 20,02 €).</div>}
        </div>
      )
    }
    case 'splitCard':
      return (
        <div className={panel}>
          {warn}
          <Feedback kind="info">Сумма {formatEuro(s.amountDue())}, наличными {formatEuro(s.tendered)}. Сколько списать с карты?</Feedback>
          <Keypad label="Karte" confirm="Списать с карты" onConfirm={s.enterSplitCard} />
        </div>
      )
    case 'change':
    case 'cashbackGive':
    case 'exchange':
      return <DrawerPanel />
    case 'askCoins': {
      const ch = sum(s.counter) - s.amountDue()
      return (
        <div className={panel}>
          {warn}
          <Feedback kind="info">В кассе нет монет <b>{s.emptyDenoms.map((d) => `${d} ct`).join(', ')}</b>. Сдача {formatEuro(ch)} не собирается. Сколько центов попросить у покупателя, чтобы сдача стала удобной?</Feedback>
          <Keypad label="Попросить" confirm="Попросить" onConfirm={s.askCoins} />
          <Btn variant="ghost" className="w-full py-2" onClick={s.backToDrawer}>Назад к ящику</Btn>
        </div>
      )
    }
    case 'complaint':
      return (
        <div className={panel}>
          {fb ?? (
            <>
              <Feedback kind="info">Покупатель говорит, что ты недодала сдачи. Пересчитай спокойно:</Feedback>
              <div className="rounded-xl bg-stone-50 p-2 text-sm space-y-0.5 font-mono">
                <div className="flex justify-between"><span>SUMME</span><b>{formatEuro(s.amountDue())}</b></div>
                <div className="flex justify-between"><span>Получено</span><b>{formatEuro(sum(s.counter))}</b></div>
                <div className="flex justify-between"><span>Ты отдала</span><b>{describePieces(s.lastGiven)}</b></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Btn variant="secondary" onClick={() => s.complaintDecide(true)}>Он прав — доплатить</Btn>
                <Btn onClick={() => s.complaintDecide(false)}>Сдача верная</Btn>
              </div>
            </>
          )}
        </div>
      )
    default:
      return null
  }
}

/** Сколько первых монет/купюр на столе уже учтено вводом (для показа «доложенных»). */
function countEntered(counter: number[], tendered: number): number {
  let acc = 0
  for (let i = 0; i < counter.length; i++) {
    if (acc >= tendered) return i
    acc += counter[i]
  }
  return counter.length
}

function DrawerPanel() {
  const s = useCheckout()
  const isCashback = s.step === 'cashbackGive'
  return (
    <div className={panel}>
      {s.lateNotice && !isCashback && <Feedback kind="info">⚠️ Покупатель доложил монеты <b>после</b> ввода. Касса считала от {formatEuro(s.entered ?? 0)} — посчитай сама: {formatEuro(sum(s.counter))} − {formatEuro(s.amountDue())}.</Feedback>}
      {s.feedback && <Feedback kind={s.feedback.kind}>{s.feedback.text}</Feedback>}
      {!s.changeOk && (
        <>
          <div className="text-xs text-stone-600">
            {s.step === 'exchange' ? <>Разменяй <b>50 €</b>: дай ровно 50 € купюрами помельче (20, 10, 5…).</>
              : isCashback ? <>Выдай покупателю <b>{formatEuro(s.cashback)}</b> наличными.</>
                : <>Получено <b>{formatEuro(sum(s.counter))}</b>. Тапай ячейки в ящике — собери сдачу.</>}
            {s.trick.kind === 'wantsCoins' && <div className="mt-1 bg-sun/40 rounded px-2 py-0.5">🪙 Только монетами!</div>}
          </div>
          <div className="rounded-xl bg-stone-800 p-2 min-h-12">
            <div className="flex justify-between text-[11px] text-stone-300 mb-1">
              <span>В руке (тапни, чтобы вернуть)</span>
              {s.level === 1 && <span className="font-mono">{formatEuro(sum(s.tray))}</span>}
            </div>
            <div className="flex flex-wrap gap-1">
              {s.tray.map((d, i) => (
                <button key={i} onClick={() => s.returnFromTray(i)}><MoneyRow pieces={[d]} small /></button>
              ))}
              {!s.tray.length && <span className="text-stone-400 text-sm">пусто</span>}
            </div>
          </div>
          {s.emptyDenoms.length > 0 && !s.askCents && s.step === 'change' && (
            <button onClick={s.openAskCoins} className="w-full rounded-xl bg-sun border border-amber-400 py-2 font-semibold">🪙 Не хватает мелочи — попросить</button>
          )}
          <div className="grid grid-cols-3 gap-1.5">
            <button onClick={s.clearTray} className="rounded-xl bg-stone-200 py-2.5 font-semibold">Сбросить</button>
            <button onClick={s.giveTray} className="col-span-2 rounded-xl bg-emerald-600 text-white py-2.5 font-bold">{isCashback || s.step === 'exchange' ? 'Отдать деньги' : 'Отдать сдачу'}</button>
          </div>
        </>
      )}
    </div>
  )
}

// ---------- итог смены ----------
export function Summary({ onBack }: { onBack: () => void }) {
  const results = useCheckout((s) => s.results)
  const forced = useCheckout((s) => s.forced)
  const points = results.reduce((a, r) => a + r.points, 0)
  const max = results.reduce((a, r) => a + r.maxPoints, 0)
  const pct = Math.round((points / Math.max(1, max)) * 100)
  const cashDiff = results.reduce((a, r) => a + r.cashDiff, 0)
  const secs = results.reduce((a, r) => a + r.seconds, 0)
  const all = results.flatMap((r, i) => r.mistakes.map((m) => ({ ...m, n: i + 1 })))
  return (
    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm overflow-y-auto">
      <div className="safe-top p-4 max-w-lg mx-auto space-y-3">
        <div className="bg-white rounded-2xl p-4 text-center shadow-xl">
          <div className="text-xs text-stone-500 mb-1">{forced ? 'Ситуация пройдена' : 'Kassenabrechnung — конец смены'}</div>
          <div className="text-5xl">{pct >= 90 ? '🏆' : pct >= 70 ? '👍' : '💪'}</div>
          <div className="text-3xl font-bold">{pct}%</div>
          <div className="text-stone-500 text-sm">{points} из {max} баллов · {results.length} покуп. · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-xl">
          <div className="font-semibold mb-1">Касса</div>
          {cashDiff === 0 ? <div className="text-emerald-700">✅ Сходится до цента</div> : (
            <div className={cashDiff > 0 ? 'text-amber-700' : 'text-red-700'}>{cashDiff > 0 ? 'Излишек' : 'Недостача'}: <b>{formatEuro(Math.abs(cashDiff))}</b></div>
          )}
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-xl">
          <div className="font-semibold mb-2">Ошибки ({all.length})</div>
          {!all.length && <div className="text-emerald-700">Ни одной ошибки!</div>}
          <ul className="space-y-1.5 text-sm">
            {all.map((m, i) => <li key={i} className="flex gap-2"><span className="text-stone-400 w-5 shrink-0">#{m.n}</span><span>{m.text}</span></li>)}
          </ul>
        </div>
        <Btn className="w-full" onClick={onBack}>Готово</Btn>
      </div>
    </div>
  )
}
