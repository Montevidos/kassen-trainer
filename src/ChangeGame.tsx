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
  const [calcInput, setCalcInput] = useState<boolean>(() => load('kt.cg.calc', false))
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
      setFb({ kind: 'fail', text: 'Неверно — пересчитай.' })
      return
    }
    sfx.key()
    const t = (typed ?? 0) + v
    setTyped(t)
    setCountedLen(counter.length)
    if (t < round.total) {
      // касса показывает остаток — покупатель докладывает
      setFb({ kind: 'info', text: 'Не хватает! Покупатель докладывает…' })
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
      finishRound(true, 'Ровно, без сдачи — верно! 👍')
      return
    }
    sfx.drawer()
    setFb(null)
    setPhase('give')
    if (round.later.length) {
      timers.current.push(window.setTimeout(() => {
        sfx.coin()
        setCounter((c) => [...c, ...round.later])
        setNotice('Покупатель доложил монеты после ввода — касса считала без них, посчитай сдачу сама')
      }, 1500))
    }
  }

  const take = (d: number) => {
    if (phase !== 'give') return
    if (isExchange && d === 5000) {
      sfx.error()
      setFb({ kind: 'fail', text: 'Нужны купюры помельче, не 50 €.' })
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
      setFb({ kind: 'fail', text: 'Только монетами, без купюр!' })
      return
    }
    const avail = DRAWER_DENOMS.filter((d) => !empty.includes(d) && !(round.kind === 'wantsCoins' && d >= 500) && !(isExchange && d === 5000))
    if (g === change) {
      sfx.ok()
      const opt = bestChange(change, avail) ?? optimalChange(change)
      setLastGiven(tray)
      if (round.kind === 'complaint') {
        setPhase('complaint')
        setFb({ kind: 'info', text: '😠 «Вы мне недодали!»' })
        return
      }
      if (tray.length > opt.length) finishRound(true, `Верно! Можно меньше монет: ${describePieces(opt)}`, 'close')
      else finishRound(true, 'Верно! 👍')
    } else {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: `Неверно — ${g > change ? 'слишком много' : 'слишком мало'}.` })
    }
  }

  const ask = (cents: number) => {
    const avail = DRAWER_DENOMS.filter((d) => !empty.includes(d))
    if (!bestChange(change + cents, avail)) {
      sfx.error()
      miss()
      setFb({ kind: 'fail', text: `С ${cents} ct сдачу всё равно не собрать.` })
      return
    }
    sfx.coin()
    const coins = optimalChange(cents, [200, 100, 50, 20, 10, 5, 2, 1])
    setCounter((c) => [...c, ...coins])
    setTyped((t) => (t ?? 0) + cents)
    setAsked(true)
    setAskedCoins(coins)
    setPhase('give')
    setFb({ kind: 'info', text: `Покупатель дал ещё ${cents} ct.` })
  }

  const complaint = (customerRight: boolean) => {
    if (customerRight) {
      sfx.error()
      miss()
      finishRound(false, `Нет — сдача была верной (${formatEuro(change)}). Не доплачивай.`)
      setFb((f) => (f ? { ...f, kind: 'fail' } : f))
    } else {
      sfx.ok()
      finishRound(true, 'Правильно, сдача верная! 👍')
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

  const [settingsOpen, setSettingsOpen] = useState(false)
  const fbColor = fb?.kind === 'ok' ? 'bg-emerald-500 text-white' : fb?.kind === 'close' ? 'bg-amber-400 text-ink'
    : fb?.kind === 'info' ? 'bg-sky-500 text-white' : 'bg-red-500 text-white shake'
  const short = typed !== null && typed < round.total
  const showDrawer = phase === 'give' || phase === 'done' || phase === 'complaint'
  const step =
    phase === 'count' ? (countedLen ? 'Посчитай, сколько доложил, и введи' : '① Посчитай деньги и введи сумму')
      : phase === 'wait' ? 'Покупатель докладывает…'
        : phase === 'ask' ? 'Сколько центов попросить у покупателя?'
          : phase === 'complaint' ? 'Покупатель говорит, что ты недодала. Он прав?'
            : phase === 'done' ? '' : isExchange ? 'Дай 50 € помельче' : '② Собери сдачу из кассы'
  const hint: Record<Round['kind'], string | null> = {
    normal: null, coinsIn: null, bigNote: null, complaint: null,
    late: null,
    shortDrawer: null,
    tooLittle: null,
    claimsExact: 'Говорит «ровно» — проверь!',
    wantsCoins: 'Просит сдачу только монетами',
    exchange: 'Просит разменять 50 €',
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-[#3a3530] select-none overflow-hidden text-ink">
      {/* шапка */}
      <div className="safe-top bg-brand text-white shrink-0">
        <div className="flex items-center gap-3 px-4 h-12 max-w-lg mx-auto w-full">
          <div className="font-bold text-lg flex-1">💶 Сдача</div>
          <div className="font-mono text-lg">{n}/{ROUNDS}</div>
          <button onClick={() => setSettingsOpen((o) => !o)} className="text-2xl w-9 h-9 rounded-full active:bg-white/20" aria-label="Настройки">⚙</button>
        </div>
      </div>

      {settingsOpen && (
        <div className="absolute top-12 inset-x-0 z-20 px-3 pt-2 safe-top">
          <div className="max-w-lg mx-auto bg-white rounded-2xl shadow-2xl p-4 space-y-3">
            <div className="font-semibold">Суммы</div>
            <div className="grid grid-cols-3 gap-2">
              {LEVELS.map((l) => (
                <button key={l.n} onClick={() => { setLevel(l.n); save('kt.cg.level', l.n); restart(l.n); setSettingsOpen(false) }}
                  className={`rounded-xl py-3 font-semibold ${level === l.n ? 'bg-sun' : 'bg-stone-100'}`}>{l.label}</button>
              ))}
            </div>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="w-5 h-5" checked={showChange} onChange={(e) => { setShowChange(e.target.checked); save('kt.cg.show', e.target.checked) }} />
              Касса подсказывает, сколько сдачи
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="w-5 h-5" checked={calcInput} onChange={(e) => { setCalcInput(e.target.checked); save('kt.cg.calc', e.target.checked) }} />
              Ввод как на калькуляторе (20 = 20 €). Выключено — как на кассе: 2000 = 20,00 €
            </label>
            <button onClick={() => setSettingsOpen(false)} className="w-full rounded-xl bg-stone-200 py-2.5 font-semibold">Закрыть</button>
          </div>
        </div>
      )}

      {/* сумма и деньги покупателя */}
      <div className="shrink-0 px-3 pt-3 max-w-lg mx-auto w-full">
        <div className="bg-white rounded-2xl p-3 shadow">
          <div className="flex items-baseline justify-between">
            <span className="text-stone-500">{isExchange ? 'Размен' : 'К оплате'}</span>
            <span className="text-3xl font-extrabold tabular-nums">{formatEuro(isExchange ? 5000 : round.total)}</span>
          </div>
          {!isExchange && typed !== null && (
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="text-stone-500">{short ? 'Не хватает' : 'Сдача'}</span>
              <span className={`text-2xl font-bold tabular-nums ${short ? 'text-red-600' : 'text-emerald-700'}`}>
                {short ? formatEuro(round.total - typed)
                  : showChange || revealed ? formatEuro(typed - round.total)
                    : <button onClick={() => setRevealed(true)} className="text-base underline text-stone-500">показать</button>}
              </span>
            </div>
          )}
          <div className="border-t border-stone-200 mt-2 pt-2">
            <div className="text-xs text-stone-500 mb-1">Покупатель дал:</div>
            {countedLen > 0 && countedLen < counter.length ? (
              <div className="flex flex-wrap items-center gap-x-2">
                <div className="opacity-30"><MoneyRow pieces={counter.slice(0, countedLen)} small /></div>
                <span className="text-sm font-semibold">+</span>
                <MoneyRow pieces={counter.slice(countedLen)} />
              </div>
            ) : (
              <MoneyRow pieces={counter} />
            )}
            {hint[round.kind] && <div className="mt-1.5 text-sm font-semibold text-amber-700">⚡ {hint[round.kind]}</div>}
          </div>
        </div>
      </div>

      {/* что делать сейчас */}
      {step && <div className="shrink-0 text-center text-white font-semibold text-lg pt-3 px-3">{step}</div>}
      {notice && phase === 'give' && <div className="shrink-0 text-center text-sun text-sm px-4">⚠️ {notice}</div>}

      {/* середина: клавиатура или ящик */}
      <div className="flex-1 min-h-0 relative">
        {showDrawer ? (
          <Canvas dpr={[1, 2]} camera={{ fov: 45, near: 0.01, far: 10 }}>
            <color attach="background" args={['#3a3530']} />
            <hemisphereLight args={['#ffffff', '#5a5048', 1.2]} />
            <directionalLight position={[0.3, 1.5, 0.6]} intensity={1.6} />
            <directionalLight position={[-0.5, 1, -0.5]} intensity={0.4} />
            <Rig />
            <Drawer onTake={take} flash={flash} empty={empty} />
          </Canvas>
        ) : phase === 'count' ? (
          <div className="h-full flex items-end px-3 pb-2 max-w-lg mx-auto">
            <CountPad key={`${n}-${countedLen}`} onEnter={enterCount} calc={calcInput} />
          </div>
        ) : phase === 'ask' ? (
          <div className="h-full flex flex-col justify-end gap-2 px-3 pb-2 max-w-lg mx-auto">
            <div className="text-stone-300 text-sm text-center">В кассе кончились монеты {round.empty.map((d) => `${d} ct`).join(', ')}. Сдача не собирается.</div>
            <div className="grid grid-cols-4 gap-2">
              {round.askOptions.map((c) => (
                <button key={c} onClick={() => ask(c)} className="rounded-2xl bg-sun py-4 text-lg font-bold">{c} ct</button>
              ))}
            </div>
            <button onClick={() => setPhase('give')} className="text-stone-300 py-2">← назад</button>
          </div>
        ) : null}

        {finished && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4 z-10">
            <div className="bg-white rounded-2xl p-6 text-center w-full max-w-sm space-y-3">
              <div className="text-6xl">{correct === ROUNDS ? '🏆' : correct >= 7 ? '👍' : '💪'}</div>
              <div className="text-3xl font-bold">{correct} из {ROUNDS}</div>
              <div className="text-stone-500">правильно с первого раза</div>
              <button onClick={() => restart()} className="w-full rounded-2xl bg-brand text-white py-4 text-lg font-bold">Ещё раз</button>
            </div>
          </div>
        )}
      </div>

      {/* низ */}
      <div className="shrink-0 safe-bottom px-3 pt-2 max-w-lg mx-auto w-full space-y-2">
        {fb && <div className={`rounded-2xl px-4 py-2.5 font-semibold ${fbColor}`}>{fb.text}</div>}

        {phase === 'give' && (
          <>
            <div className="flex items-center gap-2 min-h-12 rounded-2xl bg-stone-800 px-3 py-2">
              <span className="text-stone-400 text-sm shrink-0">В руке:</span>
              <div className="flex flex-wrap gap-1 flex-1">
                {tray.map((d, i) => (
                  <button key={i} onClick={() => setTray((t) => t.filter((_, j) => j !== i))} className="pop"><MoneyRow pieces={[d]} small /></button>
                ))}
              </div>
              {tray.length > 0 && <button onClick={() => { setTray([]); setFb(null) }} className="text-stone-300 text-xl px-1" aria-label="Вернуть всё">↺</button>}
            </div>
            <div className="flex gap-2">
              {round.empty.length > 0 && !asked && (
                <button onClick={() => { setPhase('ask'); setFb(null) }} className="rounded-2xl bg-sun px-4 font-semibold">🪙 Нет мелочи</button>
              )}
              <button onClick={give} disabled={!tray.length} className="flex-1 rounded-2xl bg-emerald-600 text-white py-4 text-lg font-bold disabled:opacity-40">
                {isExchange ? 'Отдать' : 'Отдать сдачу'}
              </button>
            </div>
          </>
        )}

        {phase === 'complaint' && (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => complaint(true)} className="rounded-2xl bg-stone-200 py-4 font-semibold">Да, доплатить</button>
            <button onClick={() => complaint(false)} className="rounded-2xl bg-emerald-600 text-white py-4 font-bold">Нет, сдача верная</button>
          </div>
        )}

        {phase === 'done' && (
          <button onClick={next} className="w-full rounded-2xl bg-emerald-600 text-white py-4 text-lg font-bold">{n >= ROUNDS ? 'Итог' : 'Дальше →'}</button>
        )}
      </div>
    </div>
  )
}

/** Клавиатура кассы: цифры заполняют сумму справа (2-0-0-2 → 20,02 €). */
function CountPad({ onEnter, calc }: { onEnter: (v: number) => void; calc: boolean }) {
  // как на кассе: цифры без запятой, «2000» = 20,00 €; кнопки купюр сразу проводят оплату.
  // calc=true — как на калькуляторе: «20» = 20 €, запятая для центов.
  const [text, setText] = useState('')
  const toCents = (t: string) => {
    if (!t) return 0
    if (!calc) return parseInt(t, 10)
    const [e, c = ''] = t.split(',')
    return parseInt(e || '0', 10) * 100 + parseInt((c + '00').slice(0, 2), 10)
  }
  const press = (k: string) => {
    sfx.key()
    if (k === '⌫') return setText((t) => t.slice(0, -1))
    setText((t) => {
      if (!calc) return (t + k).replace(/^0+/, '').slice(0, 6)
      if (k === ',') return t.includes(',') ? t : (t || '0') + ','
      const [e, c] = t.split(',')
      if (c !== undefined && c.length >= 2) return t
      if (c === undefined && e.replace(/^0+/, '').length >= 4) return t
      return (t === '0' ? '' : t) + k
    })
  }
  const display = calc ? `${text || '0'} €` : formatEuro(toCents(text))
  const submit = (v: number) => {
    onEnter(v)
    setText('')
  }
  return (
    <div className="w-full space-y-2">
      <div className="lcd rounded-2xl px-4 py-2 text-right text-3xl tabular-nums">{display}</div>
      {!calc && (
        <div className="grid grid-cols-4 gap-2">
          {[500, 1000, 2000, 5000].map((d) => (
            <button key={d} onClick={() => { sfx.key(); submit(d) }} className="rounded-2xl py-3 font-bold bg-sky-200 text-sky-950 active:scale-95">{d / 100} €</button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', calc ? ',' : '00', '0', '⌫'].map((k) => (
          <button key={k} onClick={() => press(k)} className="rounded-2xl py-3 text-2xl font-semibold bg-stone-100 active:scale-95">{k}</button>
        ))}
      </div>
      <button onClick={() => submit(toCents(text))} className="w-full rounded-2xl py-4 text-lg font-bold bg-emerald-600 text-white">{calc ? 'Готово' : 'BAR'}</button>
    </div>
  )
}
