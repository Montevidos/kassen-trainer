// Тренажёр сдачи: сумма и деньги покупателя сверху, открытый 3D-кассовый ящик — тапай купюры и монеты.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { describePieces, formatEuro, generateCashPayment, optimalChange, rand, seededRng, sum } from './engine/money'
import { coinTexture, noteTexture, tagTexture } from './game/textures'
import { MoneyRow } from './components/Money'
import { sfx } from './speech/sfx'

const ROUNDS = 10
type Level = 1 | 2 | 3
const LEVELS: { n: Level; label: string; max: number }[] = [
  { n: 1, label: 'до 20 €', max: 2000 },
  { n: 2, label: 'до 60 €', max: 6000 },
  { n: 3, label: 'до 150 €', max: 15000 },
]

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

interface Task { total: number; given: number[] }

function makeTask(rng: () => number, level: Level): Task {
  const max = LEVELS[level - 1].max
  for (;;) {
    let total = rand(rng, 50, max)
    if (level === 1 && rng() < 0.5) total = Math.round(total / 10) * 10 || 50
    const pay = generateCashPayment(total, rng, level === 1 ? 2 : 3)
    const given = [...pay.pieces, ...pay.lateCoins]
    if (sum(given) > total) return { total, given }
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

function Slot({ d, x, z, w, depth, onTake, flash }: { d: number; x: number; z: number; w: number; depth: number; onTake: (d: number) => void; flash: number }) {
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
  const label = useMemo(() => tagTexture(d >= 100 ? `${d / 100} €` : `${d} ct`, note ? '#ffffff' : '#ffd400'), [d, note])
  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onTake(d) }}>
      {/* ячейка */}
      <mesh position={[0, -0.003, 0]} receiveShadow>
        <boxGeometry args={[w - 0.006, 0.004, depth]} />
        <meshStandardMaterial color="#2b2f33" roughness={0.9} />
      </mesh>
      <mesh visible={false} position={[0, 0.02, 0]}>
        <boxGeometry args={[w, 0.05, depth]} />
      </mesh>
      <group ref={ref}>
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

function Drawer({ onTake, flash }: { onTake: (d: number) => void; flash: Record<number, number> }) {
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
        <Slot key={d} d={d} x={-W / 2 + W / 8 + i * (W / 4)} z={-(coinDepth / 2) - 0.005} w={W / 4} depth={noteDepth} onTake={onTake} flash={flash[d] ?? 0} />
      ))}
      {COIN_SLOTS.map((d, i) => (
        <Slot key={d} d={d} x={-W / 2 + W / 16 + i * (W / 8)} z={noteDepth / 2 + 0.005} w={W / 8} depth={coinDepth} onTake={onTake} flash={flash[d] ?? 0} />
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
export default function ChangeGame() {
  const [level, setLevel] = useState<Level>(() => load('kt.cg.level', 1))
  const [showChange, setShowChange] = useState<boolean>(() => load('kt.cg.show', true))
  const rng = useMemo(() => seededRng(Date.now() % 1e9), [])
  const [task, setTask] = useState<Task>(() => makeTask(rng, level))
  const [round, setRound] = useState(1)
  const [correct, setCorrect] = useState(0)
  const [firstTry, setFirstTry] = useState(true)
  const [tray, setTray] = useState<number[]>([])
  const [fb, setFb] = useState<{ kind: 'ok' | 'close' | 'fail'; text: string } | null>(null)
  const [solved, setSolved] = useState(false)
  const [finished, setFinished] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [flash, setFlash] = useState<Record<number, number>>({})
  const start = useRef(Date.now())
  const best = load<Record<string, number>>('kt.cg.best', {})

  const change = sum(task.given) - task.total

  const restart = (lvl = level) => {
    setTask(makeTask(rng, lvl))
    setRound(1)
    setCorrect(0)
    setFirstTry(true)
    setTray([])
    setFb(null)
    setSolved(false)
    setFinished(false)
    setRevealed(false)
    start.current = Date.now()
  }

  const take = (d: number) => {
    if (solved) return
    d >= 500 ? sfx.key() : sfx.coin()
    setTray((t) => [...t, d])
    setFlash((f) => ({ ...f, [d]: (f[d] ?? 0) + 1 }))
    setFb(null)
  }

  const give = () => {
    const g = sum(tray)
    if (!tray.length) return
    const opt = optimalChange(change)
    if (g === change) {
      sfx.ok()
      if (firstTry) setCorrect((c) => c + 1)
      setSolved(true)
      setRevealed(true)
      setFb(tray.length > opt.length
        ? { kind: 'close', text: `Верно! Но удобнее меньше монет: ${describePieces(opt)}` }
        : { kind: 'ok', text: `Верно! ${formatEuro(change)}` })
    } else {
      sfx.error()
      setFirstTry(false)
      setFb({ kind: 'fail', text: `Ты дала ${formatEuro(g)}, а нужно ${formatEuro(change)} — ${g > change ? 'слишком много' : 'слишком мало'}. Попробуй ещё.` })
    }
  }

  const next = () => {
    if (round >= ROUNDS) {
      const secs = Math.round((Date.now() - start.current) / 1000)
      if (correct === ROUNDS) {
        const key = `l${level}`
        if (!best[key] || secs < best[key]) save('kt.cg.best', { ...best, [key]: secs })
      }
      setFinished(true)
      return
    }
    setRound((r) => r + 1)
    setTask(makeTask(rng, level))
    setTray([])
    setFb(null)
    setSolved(false)
    setFirstTry(true)
    setRevealed(false)
  }

  const fbColor = fb?.kind === 'ok' ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : fb?.kind === 'close' ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-red-50 border-red-300 text-red-900 shake'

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
          <div className="text-sm font-mono">{round}/{ROUNDS} ✓{correct}</div>
        </div>
      </div>

      {/* табло кассы + деньги покупателя */}
      <div className="shrink-0 px-2 pt-2 max-w-lg mx-auto w-full space-y-1.5">
        <div className="lcd rounded-xl px-3 py-2 border-4 border-stone-700">
          <div className="flex justify-between text-lg"><span>SUMME</span><b className="tabular-nums">{formatEuro(task.total)}</b></div>
          <div className="flex justify-between text-sm opacity-80"><span>BAR gegeben</span><span className="tabular-nums">{formatEuro(sum(task.given))}</span></div>
          <div className="flex justify-between text-xl text-sun font-bold">
            <span>RÜCKGELD</span>
            {showChange || revealed
              ? <span className="tabular-nums">{formatEuro(change)}</span>
              : <button onClick={() => setRevealed(true)} className="text-sm underline">??? показать</button>}
          </div>
        </div>
        <div className="rounded-xl bg-amber-100 border border-amber-300 px-2 py-1">
          <div className="text-[11px] text-amber-900">Покупатель дал:</div>
          <MoneyRow pieces={task.given} small />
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
          <Drawer onTake={take} flash={flash} />
        </Canvas>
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

      {/* лоток + кнопки */}
      <div className="shrink-0 safe-bottom px-2 pt-1.5 max-w-lg mx-auto w-full space-y-1.5">
        {fb && <div className={`rounded-xl border px-3 py-1.5 text-sm ${fbColor}`}>{fb.text}</div>}
        <div className="rounded-xl bg-stone-800 p-2 min-h-14">
          <div className="flex justify-between text-[11px] text-stone-300 mb-1">
            <span>В руке — тапни, чтобы вернуть в кассу</span>
            {level === 1 && <span className="font-mono">{formatEuro(sum(tray))}</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {tray.map((d, i) => (
              <button key={i} onClick={() => !solved && setTray((t) => t.filter((_, j) => j !== i))} className="pop">
                <MoneyRow pieces={[d]} small />
              </button>
            ))}
            {!tray.length && <span className="text-stone-400 text-sm py-1.5">пусто — тапай купюры и монеты в ящике</span>}
          </div>
        </div>
        {solved ? (
          <button onClick={next} className="w-full rounded-xl bg-emerald-600 text-white py-3.5 text-lg font-bold">{round >= ROUNDS ? 'Итог' : 'Следующий покупатель →'}</button>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            <button onClick={() => { setTray([]); setFb(null) }} className="rounded-xl bg-stone-500 text-white py-3.5 font-semibold">Сбросить</button>
            <button onClick={give} className="col-span-2 rounded-xl bg-emerald-600 text-white py-3.5 font-bold">Отдать сдачу</button>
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
