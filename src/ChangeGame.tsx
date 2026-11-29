// Тренажёр сдачи: табло кассы, деньги покупателя и открытый 3D-кассовый ящик — тапай купюры и монеты.
// Кроме обычных покупателей бывают ситуации: мелочь после ввода, нет мелочи в кассе, дал меньше, «passt genau»,
// сдача монетами, размен, крупная купюра, жалоба на сдачу.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { bestChange, describePieces, DRAWER_DENOMS, formatEuro, optimalChange, seededRng, sum } from './engine/money'
import { coinTexture, noteTexture, tagTexture } from './game/textures'
import { MoneyRow } from './components/Money'
import { sfx } from './speech/sfx'
import { KIND_LABEL, LEVELS, makeRound, type Level, type Round } from './rounds'

const ROUNDS = 10

/** Только для разработки: #kind=late — всегда эта ситуация. */
const DEV_KIND = import.meta.env.DEV ? (new URLSearchParams(location.hash.slice(1)).get('kind') as Round['kind'] | null) ?? undefined : undefined

function load<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : d
  } catch {
    return d
  }
}
function save(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* ignore */
  }
}

// ---------- 3D: открытый кассовый ящик ----------
const NOTE_SLOTS = [5000, 2000, 1000, 500]
const COIN_SLOTS = [200, 100, 50, 20, 10, 5, 2, 1]
const W = 0.64

function Rig() {
  const { camera, size } = useThree()
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    // подбираем расстояние так, чтобы ящик занимал всю ширину экрана
    cam.fov = 45
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * aspect)
    const dist = Math.max(0.6, (W / 2 + 0.05) / Math.tan(hfov / 2))
    cam.position.set(0, dist * 0.97, dist * 0.22)
    cam.lookAt(0, 0, 0.01)
    cam.updateProjectionMatrix()
  }, [camera, size])
  return null
}

function Coin({ d, y = 0, x = 0, z = 0 }: { d: number; y?: number; x?: number; z?: number }) {
  const r = ({ 1: 0.0081, 2: 0.0094, 5: 0.0106, 10: 0.0099, 20: 0.0111, 50: 0.0121, 100: 0.0116, 200: 0.0128 } as Record<number, number>)[d] * 1.6
  const top = useMemo(() => coinTexture(d), [d])
  const rim = d <= 5 ? '#b5652e' : d <= 50 ? '#cfa93a' : d === 100 ? '#d9c46a' : '#c9ccd1'
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.0026, 0]}>
        <cylinderGeometry args={[r, r, 0.0052, 24]} />
        <meshStandardMaterial color={rim} metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.0053, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r, 24]} />
        <meshStandardMaterial map={top} metalness={0.35} roughness={0.45} />
      </mesh>
    </group>
  )
}

function Slot({ d, x, z, w, depth, onTake, flash, empty }: { d: number; x: number; z: number; w: number; depth: number; onTake: (d: number) => void; flash: number; empty: boolean }) {
  const note = d >= 500
  const ref = useRef<THREE.Group>(null)
  const lift = useRef(0)
  useEffect(() => {
    lift.current = 1
  }, [flash])
  useFrame((_, dt) => {
    if (!ref.current) return
    lift.current = Math.max(0, lift.current - dt * 5)
    ref.current.position.y = lift.current * 0.012
  })
  const tex = useMemo(() => (note ? noteTexture(d) : null), [d, note])
  const label = useMemo(() => (empty ? tagTexture('leer', '#c1121f') : tagTexture(d >= 100 ? `${d / 100} €` : `${d} ct`, note ? '#ffffff' : '#ffd400')), [d, note, empty])
  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); if (!empty) onTake(d) }}>
      {/* ячейка */}
      <mesh position={[0, -0.003, 0]} receiveShadow>
        <boxGeometry args={[w - 0.006, 0.004, depth]} />
        <meshStandardMaterial color={empty ? '#3a2020' : '#2b2f33'} roughness={0.9} />
      </mesh>
      <mesh visible={false} position={[0, 0.02, 0]}>
        <boxGeometry args={[w, 0.05, depth]} />
      </mesh>
      <group ref={ref} visible={!empty}>
        {note ? (
          <>
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <mesh key={k} position={[0, 0.001 + k * 0.0012, -0.012 + k * 0.004]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                <planeGeometry args={[depth * 0.92, w * 0.86]} />
                <meshStandardMaterial map={tex} side={THREE.DoubleSide} />
              </mesh>
            ))}
            {/* прижимная пластина */}
            <mesh position={[0, 0.012, depth * 0.18]} rotation={[0.15, 0, 0]}>
              <boxGeometry args={[w * 0.7, 0.004, 0.018]} />
              <meshStandardMaterial color="#9aa1a8" metalness={0.8} roughness={0.25} />
            </mesh>
          </>
        ) : (
          <>
            {[0, 1, 2, 3, 4, 5, 6].map((k) => (
              <Coin key={k} d={d} y={k * 0.0052} x={(k % 2) * 0.002 - 0.001} z={-0.012} />
            ))}
            {[0, 1, 2].map((k) => (
              <Coin key={`b${k}`} d={d} y={k * 0.0052} x={0.004 - (k % 2) * 0.008} z={0.022} />
            ))}
          </>
        )}
      </group>
      <sprite position={note ? [0, 0.03, -depth / 2 + 0.02] : [0, 0.02, depth / 2 + 0.018]} scale={note ? [0.1, 0.036, 1] : [0.07, 0.026, 1]}>
        <spriteMaterial map={label} depthTest={false} />
      </sprite>
    </group>
  )
}

function Drawer({ onTake, flash, empty }: { onTake: (d: number) => void; flash: Record<number, number>; empty: number[] }) {
  const noteDepth = 0.19
  const coinDepth = 0.12
  return (
    <group>
      {/* корпус ящика */}
      <mesh position={[0, -0.03, 0]} receiveShadow>
        <boxGeometry args={[W + 0.04, 0.05, noteDepth + coinDepth + 0.05]} />
        <meshStandardMaterial color="#1d1f22" roughness={0.8} />
      </mesh>
      {/* бортики и перегородки */}
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[sgn * (W / 2 + 0.01), 0.01, 0]}>
          <boxGeometry args={[0.02, 0.04, noteDepth + coinDepth + 0.05]} />
          <meshStandardMaterial color="#2a2d31" />
        </mesh>
      ))}
      <mesh position={[0, 0.008, (noteDepth + coinDepth) / 2 + 0.02]}>
        <boxGeometry args={[W + 0.04, 0.035, 0.012]} />
        <meshStandardMaterial color="#3a3f45" />
      </mesh>
      {NOTE_SLOTS.map((d, i) => (
        <Slot key={d} d={d} x={-W / 2 + W / 8 + i * (W / 4)} z={-(coinDepth / 2) - 0.005} w={W / 4} depth={noteDepth} onTake={onTake} flash={flash[d] ?? 0} empty={empty.includes(d)} />
      ))}
      {COIN_SLOTS.map((d, i) => (
        <Slot key={d} d={d} x={-W / 2 + W / 16 + i * (W / 8)} z={noteDepth / 2 + 0.005} w={W / 8} depth={coinDepth} onTake={onTake} flash={flash[d] ?? 0} empty={empty.includes(d)} />
      ))}
      {/* пол вокруг */}
      <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3, 3]} />
        <meshStandardMaterial color="#3a3530" />
      </mesh>
    </group>
  )
}

// ---------- экран ----------
type Phase = 'count' | 'wait' | 'give' | 'ask' | 'complaint' | 'done'
type Fb = { kind: 'ok' | 'close' | 'fail' | 'info'; text: string } | null

export default function ChangeGame() {
  const [level, setLevel] = useState<Level>(() => load('kt.cg.level', 1))
  const [showChange, setShowChange] = useState<boolean>(() => load('kt.cg.show', true))
  const rng = useMemo(() => seededRng(Date.now() % 1e9), [])
  const [round, setRound] = useState<Round>(() => makeRound(rng, level, DEV_KIND))
  const [n, setN] = useState(1)
  const [correct, setCorrect] = useState(0)
  const [, setFirstTry] = useState(true)
  const firstRef = useRef(true)
  const [counter, setCounter] = useState<number[]>(round.given) // деньги покупателя на столе
  const [typed, setTyped] = useState<number | null>(null) // что «введено» в кассу (для табло)
  const [phase, setPhase] = useState<Phase>('count')
  const [countedLen, setCountedLen] = useState(0) // сколько первых купюр/монет уже введено в кассу
  const [tray, setTray] = useState<number[]>([])
  const [lastGiven, setLastGiven] = useState<number[]>([])
  const [fb, setFb] = useState<Fb>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [finished, setFinished] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [asked, setAsked] = useState(false)
  const [askedCoins, setAskedCoins] = useState<number[]>([])
  const [flash, setFlash] = useState<Record<number, number>>({})
  const start = useRef(Date.now())
  const timers = useRef<number[]>([])
  const best = load<Record<string, number>>('kt.cg.best', {})

  // монеты, которые дал покупатель, теперь есть в кассе; остальные ячейки по-прежнему пустые
  const empty = round.empty.filter((d) => !askedCoins.includes(d))
  const onCounter = sum(counter)
  const change = onCounter - round.total
  const isExchange = round.kind === 'exchange'

  // начало раунда
  useEffect(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    setCounter(round.given)
    setTray([])
    setFb(null)
    setNotice(null)
    setRevealed(false)
    setAsked(false)
    setAskedCoins([])
    setFirstTry(true)
    firstRef.current = true
    setLastGiven([])
    setCountedLen(0)
    if (round.kind === 'exchange') {
      setPhase('give')
      setTyped(5000)
    } else {
      // как на кассе: сначала посчитать деньги покупателя и ввести сумму
      setPhase('count')
      setTyped(null)
    }
    return () => timers.current.forEach(clearTimeout)
  }, [round])

  const miss = () => {
    firstRef.current = false
    setFirstTry(false)
  }

  const restart = (lvl = level) => {
    setRound(makeRound(rng, lvl, DEV_KIND))
    setN(1)
    setCorrect(0)
    setFinished(false)
    start.current = Date.now()
  }

  const finishRound = (ok: boolean, text: string, kind: 'ok' | 'close' = 'ok') => {
    if (ok && firstRef.current) setCorrect((c) => c + 1)
    setRevealed(true)
    setFb({ kind, text })
    setPhase('done')
  }

  // посчитала деньги на столе и ввела сумму в кассу
  const enterCount = (v: number) => {
    const fresh = counter.slice(countedLen)
    const expected = sum(fresh)
    if (v !== expected) {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: `Неверно — ${countedLen ? 'пересчитай, сколько покупатель доложил' : 'пересчитай деньги на столе'}.` })
      return
    }
    sfx.key()
    const t = (typed ?? 0) + v
    setTyped(t)
    setCountedLen(counter.length)
    if (t < round.total) {
      // касса показывает остаток — покупатель докладывает
      setFb({ kind: 'info', text: `Касса: REST ${formatEuro(round.total - t)} — не хватает. Покупатель: «Oh, Entschuldigung!» — и докладывает.` })
      setPhase('wait')
      timers.current.push(window.setTimeout(() => {
        sfx.coin()
        setCounter((c) => [...c, ...(round.rest.length ? round.rest : [5000])])
        setPhase('count')
      }, 1700))
      return
    }
    if (t === round.total) {
      sfx.ok()
      finishRound(true, 'Ровно, без сдачи — верно!')
      return
    }
    sfx.drawer()
    setFb(null)
    setPhase('give')
    if (round.later.length) {
      timers.current.push(window.setTimeout(() => {
        sfx.coin()
        setCounter((c) => [...c, ...round.later])
        setNotice(`Покупатель доложил ${describePieces(round.later)} уже после ввода. Касса посчитала сдачу без них — посчитай сама.`)
      }, 1500))
    }
  }

  const take = (d: number) => {
    if (phase !== 'give') return
    if (isExchange && d === 5000) {
      sfx.error()
      setFb({ kind: 'fail', text: 'Это та же пятидесятка — для размена нужны купюры помельче.' })
      return
    }
    d >= 500 ? sfx.key() : sfx.coin()
    setTray((t) => [...t, d])
    setFlash((f) => ({ ...f, [d]: (f[d] ?? 0) + 1 }))
    setFb(null)
  }

  const give = () => {
    if (!tray.length || phase !== 'give') return
    const g = sum(tray)
    if (round.kind === 'wantsCoins' && tray.some((d) => d >= 500)) {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: 'Покупатель просил сдачу только монетами («nur in Münzen») — без купюр.' })
      return
    }
    const avail = DRAWER_DENOMS.filter((d) => !empty.includes(d) && !(round.kind === 'wantsCoins' && d >= 500) && !(isExchange && d === 5000))
    if (g === change) {
      sfx.ok()
      const opt = bestChange(change, avail) ?? optimalChange(change)
      setLastGiven(tray)
      if (round.kind === 'complaint') {
        setPhase('complaint')
        setFb({ kind: 'info', text: '😠 «Moment mal, Sie haben mir zu wenig rausgegeben!» — Покупатель говорит, что ты недодала сдачи.' })
        return
      }
      if (tray.length > opt.length) finishRound(true, `Сумма верная! Но удобнее меньше монет: ${describePieces(opt)}`, 'close')
      else finishRound(true, isExchange ? `Размен верный: ${describePieces(tray)}` : `Верно! ${formatEuro(change)}`)
    } else {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: `Неверно — ${g > change ? 'слишком много' : 'слишком мало'}. Пересчитай и попробуй ещё.` })
    }
  }

  const ask = (cents: number) => {
    const avail = DRAWER_DENOMS.filter((d) => !empty.includes(d))
    if (!bestChange(change + cents, avail)) {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: `С ${cents} ct сдача будет ${formatEuro(change + cents)} — её всё равно не собрать без ${round.empty.map((d) => `${d} ct`).join(', ')}.` })
      return
    }
    sfx.coin()
    const coins = optimalChange(cents, [200, 100, 50, 20, 10, 5, 2, 1])
    setCounter((c) => [...c, ...coins])
    setTyped((t) => (t ?? 0) + cents)
    setAsked(true)
    setAskedCoins(coins)
    setPhase('give')
    setFb({ kind: 'info', text: `Покупатель дал ещё ${cents} ct. Сдача теперь ${formatEuro(change + cents)}.` })
  }

  const complaint = (customerRight: boolean) => {
    if (customerRight) {
      sfx.error()
      miss()
      finishRound(false, `Нет! Сдача была верной: ${formatEuro(onCounter)} − ${formatEuro(round.total)} = ${formatEuro(change)}, ты дала ${describePieces(lastGiven)}. Не доплачивай — иначе в кассе будет недостача.`)
      setFb((f) => (f ? { ...f, kind: 'fail' } : f))
    } else {
      sfx.ok()
      finishRound(true, 'Правильно: ты спокойно пересчитала — сдача верная. Покупатель: «Ach so, Entschuldigung!»')
    }
  }

  const next = () => {
    if (n >= ROUNDS) {
      const secs = Math.round((Date.now() - start.current) / 1000)
      if (correct === ROUNDS) {
        const key = `l${level}`
        if (!best[key] || secs < best[key]) save('kt.cg.best', { ...best, [key]: secs })
      }
      setFinished(true)
      return
    }
    setN((x) => x + 1)
    setRound(makeRound(rng, level, DEV_KIND))
  }

  const fbColor = fb?.kind === 'ok' ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : fb?.kind === 'close' ? 'bg-amber-50 border-amber-300 text-amber-900'
    : fb?.kind === 'info' ? 'bg-sky-50 border-sky-300 text-sky-900' : 'bg-red-50 border-red-300 text-red-900 shake'
  const lcdChange = typed !== null ? typed - round.total : null

  return (
    <div className="fixed inset-0 flex flex-col bg-[#3a3530] select-none overflow-hidden">
      {/* шапка */}
      <div className="safe-top bg-brand text-white shrink-0">
        <div className="flex items-center gap-2 px-3 h-11 max-w-lg mx-auto w-full">
          <div className="font-bold flex-1">💶 Сдача</div>
          <div className="flex gap-1">
            {LEVELS.map((l) => (
              <button key={l.n} onClick={() => { setLevel(l.n); save('kt.cg.level', l.n); restart(l.n) }}
                className={`text-xs rounded-full px-2 py-1 font-semibold ${level === l.n ? 'bg-sun text-ink' : 'bg-white/15'}`}>{l.label}</button>
            ))}
          </div>
          <div className="text-sm font-mono">{n}/{ROUNDS} ✓{correct}</div>
        </div>
      </div>

      {/* табло кассы + деньги покупателя */}
      <div className="shrink-0 px-2 pt-2 max-w-lg mx-auto w-full space-y-1.5">
        <div className="lcd rounded-xl px-3 py-2 border-4 border-stone-700">
          {isExchange ? (
            <div className="flex justify-between text-xl text-sun font-bold"><span>WECHSELN</span><span className="tabular-nums">50,00 €</span></div>
          ) : (
            <>
              <div className="flex justify-between text-lg"><span>SUMME</span><b className="tabular-nums">{formatEuro(round.total)}</b></div>
              <div className="flex justify-between text-sm opacity-80"><span>BAR gegeben</span><span className="tabular-nums">{typed !== null ? formatEuro(typed) : '— введи сама'}</span></div>
              <div className="flex justify-between text-xl text-sun font-bold">
                <span>{lcdChange !== null && lcdChange < 0 ? 'REST' : 'RÜCKGELD'}</span>
                {lcdChange === null ? <span className="text-sm">—</span>
                  : showChange || revealed ? <span className="tabular-nums">{formatEuro(Math.abs(lcdChange))}</span>
                    : <button onClick={() => setRevealed(true)} className="text-sm underline">??? показать</button>}
              </div>
            </>
          )}
        </div>
        <div className="rounded-xl bg-amber-100 border border-amber-300 px-2 py-1">
          <div className="flex justify-between text-[11px] text-amber-900">
            <span>Покупатель дал:</span>
            {round.kind !== 'normal' && <span className="font-semibold">⚡ {KIND_LABEL[round.kind]}</span>}
          </div>
          {countedLen > 0 && countedLen < counter.length ? (
            <div className="flex flex-wrap items-center gap-x-2">
              <div className="opacity-40"><MoneyRow pieces={counter.slice(0, countedLen)} small /></div>
              <span className="text-[11px] text-amber-900 font-semibold">+ доложил:</span>
              <MoneyRow pieces={counter.slice(countedLen)} small />
            </div>
          ) : (
            <MoneyRow pieces={counter} small />
          )}
          {round.line && (
            <div className="text-xs mt-1 text-amber-950"><b>«{round.line.de}»</b> <span className="opacity-70">— {round.line.ru}</span></div>
          )}
        </div>
      </div>

      {/* 3D-ящик */}
      <div className="flex-1 min-h-0 relative">
        <Canvas dpr={[1, 2]} camera={{ fov: 45, near: 0.01, far: 10 }}>
          <color attach="background" args={['#3a3530']} />
          <hemisphereLight args={['#ffffff', '#5a5048', 1.2]} />
          <directionalLight position={[0.3, 1.5, 0.6]} intensity={1.6} />
          <directionalLight position={[-0.5, 1, -0.5]} intensity={0.4} />
          <Rig />
          <Drawer onTake={take} flash={flash} empty={empty} />
        </Canvas>
        {notice && phase === 'give' && (
          <div className="absolute top-1 inset-x-2 max-w-lg mx-auto rounded-xl bg-sky-50/95 border border-sky-300 text-sky-900 text-xs px-3 py-1.5">⚠️ {notice}</div>
        )}
        {finished && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-5 text-center w-full max-w-sm space-y-2">
              <div className="text-5xl">{correct === ROUNDS ? '🏆' : correct >= 7 ? '👍' : '💪'}</div>
              <div className="text-3xl font-bold">{correct} / {ROUNDS}</div>
              <div className="text-stone-500 text-sm">с первой попытки · {Math.round((Date.now() - start.current) / 1000)} сек
                {best[`l${level}`] ? ` · рекорд ${best[`l${level}`]} сек` : ''}</div>
              <button onClick={() => restart()} className="w-full rounded-xl bg-brand text-white py-3 font-bold">Ещё раз</button>
            </div>
          </div>
        )}
      </div>

      {/* низ */}
      <div className="shrink-0 safe-bottom px-2 pt-1.5 max-w-lg mx-auto w-full space-y-1.5">
        {fb && <div className={`rounded-xl border px-3 py-1.5 text-sm ${fbColor}`}>{fb.text}</div>}

        {phase === 'count' && (
          <CountPad key={`${n}-${countedLen}`} label={countedLen ? 'Сколько доложил покупатель?' : 'Посчитай деньги покупателя и введи сумму'} onEnter={enterCount} />
        )}

        {phase === 'ask' && (
          <>
            <div className="text-xs text-stone-300 text-center">Сколько центов попросить у покупателя, чтобы сдачу можно было собрать?</div>
            <div className="grid grid-cols-4 gap-1.5">
              {round.askOptions.map((c) => (
                <button key={c} onClick={() => ask(c)} className="rounded-xl bg-sun text-ink py-3 font-bold">{c} ct</button>
              ))}
            </div>
            <button onClick={() => setPhase('give')} className="w-full text-sm text-stone-300 py-1">← назад к ящику</button>
          </>
        )}

        {phase === 'complaint' && (
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={() => complaint(true)} className="rounded-xl bg-stone-200 text-ink py-3.5 font-semibold">Он прав — доплатить</button>
            <button onClick={() => complaint(false)} className="rounded-xl bg-emerald-600 text-white py-3.5 font-bold">Сдача верная</button>
          </div>
        )}

        {(phase === 'give' || phase === 'done') && (
          <div className="rounded-xl bg-stone-800 p-2 min-h-14">
            <div className="flex justify-between text-[11px] text-stone-300 mb-1">
              <span>В руке — тапни, чтобы вернуть в кассу</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {tray.map((d, i) => (
                <button key={i} onClick={() => phase === 'give' && setTray((t) => t.filter((_, j) => j !== i))} className="pop">
                  <MoneyRow pieces={[d]} small />
                </button>
              ))}
              {!tray.length && <span className="text-stone-400 text-sm py-1.5">{phase === 'done' ? '' : 'пусто — тапай купюры и монеты в ящике'}</span>}
            </div>
          </div>
        )}

        {phase === 'give' && round.empty.length > 0 && !asked && (
          <button onClick={() => { setPhase('ask'); setFb(null) }} className="w-full rounded-xl bg-sun text-ink py-2.5 font-semibold">🪙 В кассе нет мелочи — попросить у покупателя</button>
        )}

        {phase === 'done' ? (
          <button onClick={next} className="w-full rounded-xl bg-emerald-600 text-white py-3.5 text-lg font-bold">{n >= ROUNDS ? 'Итог' : 'Следующий покупатель →'}</button>
        ) : phase === 'give' && (
          <div className="grid grid-cols-3 gap-1.5">
            <button onClick={() => { setTray([]); setFb(null) }} className="rounded-xl bg-stone-500 text-white py-3.5 font-semibold">Сбросить</button>
            <button onClick={give} className="col-span-2 rounded-xl bg-emerald-600 text-white py-3.5 font-bold">{isExchange ? 'Отдать деньги' : 'Отдать сдачу'}</button>
          </div>
        )}
        <label className="flex items-center justify-center gap-2 text-xs text-stone-300 pb-1">
          <input type="checkbox" checked={showChange} onChange={(e) => { setShowChange(e.target.checked); save('kt.cg.show', e.target.checked) }} />
          Касса показывает сдачу (выключи — считай сама)
        </label>
      </div>
    </div>
  )
}

/** Клавиатура кассы: цифры заполняют сумму справа (2-0-0-2 → 20,02 €). */
function CountPad({ label, onEnter }: { label: string; onEnter: (v: number) => void }) {
  const [digits, setDigits] = useState('')
  const value = parseInt(digits || '0', 10)
  const press = (k: string) => {
    sfx.key()
    if (k === 'C') return setDigits('')
    if (k === '⌫') return setDigits((d) => d.slice(0, -1))
    setDigits((d) => (d + k).replace(/^0+/, '').slice(0, 6))
  }
  return (
    <div className="rounded-xl bg-stone-800 p-2 space-y-1.5">
      <div className="lcd rounded-lg px-3 py-1.5 flex justify-between items-baseline">
        <span className="text-[11px] opacity-80 leading-tight pr-2">{label}</span>
        <span className="text-xl tabular-nums whitespace-nowrap">{formatEuro(value)}</span>
      </div>
      <div className="grid grid-cols-6 gap-1">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '00', '⌫'].map((k) => (
          <button key={k} onClick={() => press(k)} className={`rounded-lg py-2.5 text-lg font-semibold active:scale-95 ${k === '⌫' ? 'bg-stone-400 text-stone-900' : 'bg-stone-100 text-stone-900'}`}>{k}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1">
        <button onClick={() => press('C')} className="rounded-lg py-2.5 font-bold bg-red-300 text-red-950">C</button>
        <button onClick={() => { onEnter(value); setDigits('') }} className="col-span-2 rounded-lg py-2.5 font-bold bg-emerald-600 text-white">BAR ⏎</button>
      </div>
    </div>
  )
}
