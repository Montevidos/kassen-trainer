import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useCheckout, type CamView } from '../checkoutStore'
import { ProductMesh, QtyTag } from './Product3D'
import { lookOf } from '../looks'
import { beltTexture, coinTexture, floorTexture, noteTexture, tagTexture } from '../textures'
import { formatEuro } from '../../engine/money'
import { getSettings } from '../../store/storage'
import type { BasketItem } from '../../engine/customer'

const COUNTER_Y = 0.9
const BELT_X = -0.375
const SCANNER_Z = -0.5

// ---------- камера ----------
const CAMS: Record<CamView, { pos: [number, number, number]; target: [number, number, number] }> = {
  counter: { pos: [0.06, 2.5, 0.78], target: [0.0, 0.8, -0.98] },
  drawer: { pos: [0.25, 1.95, 0.72], target: [0.25, 0.7, 0.2] },
  customer: { pos: [0.1, 1.45, -0.7], target: [0.12, 1.05, -2.4] },
}

export function CameraRig() {
  const cam = useCheckout((s) => s.cam)
  const { camera, size } = useThree()
  const target = useRef(new THREE.Vector3(...CAMS.counter.target))
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera
    persp.fov = size.width / size.height < 0.75 ? 64 : 48
    persp.updateProjectionMatrix()
  }, [size, camera])
  useFrame((_, dt) => {
    const p = CAMS[cam]
    const k = 1 - Math.pow(0.002, dt)
    camera.position.lerp(new THREE.Vector3(...p.pos), k)
    target.current.lerp(new THREE.Vector3(...p.target), k)
    camera.lookAt(target.current)
  })
  return null
}

// ---------- магазин вокруг ----------
export function StoreBackdrop() {
  const floor = useMemo(() => floorTexture(), [])
  const shelves = useMemo(() => {
    const colors = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#264653', '#8ecae6', '#ffb703', '#fb8500', '#90be6d', '#c77dff']
    const out: { x: number; y: number; z: number; c: string; w: number }[] = []
    for (let s = 0; s < 4; s++) for (let row = 0; row < 4; row++) for (let i = 0; i < 10; i++) {
      out.push({ x: -3 + s * 1.7 + i * 0.15, y: 0.35 + row * 0.42, z: -5.4, c: colors[(s * 7 + row * 3 + i) % colors.length], w: 0.12 })
    }
    return out
  }, [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial map={floor} />
      </mesh>
      {/* стеллажи */}
      {[-2.3, -0.6, 1.1, 2.8].map((x) => (
        <mesh key={x} position={[x, 0.95, -5.6]}>
          <boxGeometry args={[1.6, 1.9, 0.5]} />
          <meshStandardMaterial color="#9aa3ab" />
        </mesh>
      ))}
      {shelves.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]}>
          <boxGeometry args={[p.w, 0.3, 0.25]} />
          <meshStandardMaterial color={p.c} />
        </mesh>
      ))}
      {/* стены */}
      <mesh position={[0, 2.5, -6.5]}>
        <planeGeometry args={[30, 5]} />
        <meshStandardMaterial color="#f1ede4" />
      </mesh>
      <mesh position={[0, 2.85, -6.45]}>
        <planeGeometry args={[30, 0.5]} />
        <meshStandardMaterial color="#d7141a" />
      </mesh>
      {/* соседняя касса */}
      <mesh position={[-2.2, 0.45, -1.1]}>
        <boxGeometry args={[1.2, 0.9, 1.8]} />
        <meshStandardMaterial color="#4b5057" />
      </mesh>
      {/* лампы */}
      {[-2, 0, 2].map((x) => (
        <mesh key={x} position={[x, 3.2, -2.5]}>
          <boxGeometry args={[1.2, 0.04, 0.2]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={1.2} />
        </mesh>
      ))}
    </group>
  )
}

// ---------- кассовый стол, лента, сканер ----------
export function CounterAndBelt() {
  const step = useCheckout((s) => s.step)
  const scanning = useCheckout((s) => s.scanningUid)
  const belt = useMemo(() => beltTexture(), [])
  useFrame((_, dt) => {
    if (step === 'scan' || scanning) belt.offset.y -= dt * 0.6
  })
  return (
    <group>
      {/* корпус */}
      <mesh position={[0.05, 0.44, -1.1]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.88, 1.8]} />
        <meshStandardMaterial color="#3d4248" />
      </mesh>
      <mesh position={[0.05, 0.885, -1.1]} receiveShadow>
        <boxGeometry args={[1.52, 0.03, 1.82]} />
        <meshStandardMaterial color="#cfd3d6" />
      </mesh>
      {/* лента */}
      <mesh position={[BELT_X, COUNTER_Y + 0.006, -1.32]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.46, 1.36]} />
        <meshStandardMaterial map={belt} roughness={0.9} />
      </mesh>
      {[BELT_X - 0.245, BELT_X + 0.245].map((x) => (
        <mesh key={x} position={[x, COUNTER_Y + 0.02, -1.32]}>
          <boxGeometry args={[0.03, 0.04, 1.36]} />
          <meshStandardMaterial color="#8a9096" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* сканер */}
      <mesh position={[BELT_X, COUNTER_Y + 0.004, SCANNER_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.3, 0.22]} />
        <meshStandardMaterial color="#1b2a2f" metalness={0.6} roughness={0.15} />
      </mesh>
      <ScanLaser active={!!scanning} />
      <mesh position={[BELT_X, COUNTER_Y + 0.1, SCANNER_Z - 0.13]}>
        <boxGeometry args={[0.3, 0.2, 0.04]} />
        <meshStandardMaterial color="#2c3135" />
      </mesh>
      {/* зона упаковки */}
      <mesh position={[0.37, COUNTER_Y + 0.003, -1.05]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.62, 0.75]} />
        <meshStandardMaterial color="#b9bec2" />
      </mesh>
      {/* тарелка для сдачи */}
      <mesh position={[0.02, COUNTER_Y + 0.01, -1.5]}>
        <cylinderGeometry args={[0.09, 0.07, 0.02, 24]} />
        <meshStandardMaterial color="#d7141a" />
      </mesh>
    </group>
  )
}

function ScanLaser({ active }: { active: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const m = ref.current.material as THREE.MeshBasicMaterial
    m.opacity = active ? 0.9 : 0.45 + Math.sin(clock.elapsedTime * 6) * 0.1
  })
  return (
    <mesh ref={ref} position={[BELT_X, COUNTER_Y + 0.006, SCANNER_Z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.26, 0.006]} />
      <meshBasicMaterial color="#ff2222" transparent opacity={0.5} />
    </mesh>
  )
}

// ---------- товары на ленте ----------
function beltLayout(items: BasketItem[]) {
  const sizes = items.map((it) => {
    const [w, , d] = lookOf(it.product.id).size
    return Math.max(d, Math.min(w, 0.3) * 0.6) + 0.05
  })
  const total = sizes.reduce((a, b) => a + b, 0)
  const room = 1.25
  const k = total > room ? room / total : 1
  let z = -0.72
  return items.map((_, i) => {
    const pos = z - (sizes[i] * k) / 2
    z -= sizes[i] * k
    return pos
  })
}

export function BeltItems() {
  const items = useCheckout((s) => s.belt)
  const step = useCheckout((s) => s.step)
  const scanning = useCheckout((s) => s.scanningUid)
  const scanItem = useCheckout((s) => s.scanItem)
  const zs = beltLayout(items)
  const lastZ = zs.length ? zs[zs.length - 1] - 0.12 : -0.9
  return (
    <group>
      {items.map((it, i) => (
        <BeltItem key={it.uid} item={it} z={zs[i]} scanning={scanning === it.uid}
          onTap={(e) => {
            e.stopPropagation()
            if (step === 'scan') scanItem(it.uid)
          }} />
      ))}
      {/* разделитель «Warentrenner» за последним товаром */}
      {items.length > 0 && (
        <mesh position={[BELT_X, COUNTER_Y + 0.03, lastZ]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, 0.4, 3]} />
          <meshStandardMaterial color="#e9c46a" />
        </mesh>
      )}
    </group>
  )
}

function BeltItem({ item, z, scanning, onTap }: { item: BasketItem; z: number; scanning: boolean; onTap: (e: ThreeEvent<MouseEvent>) => void }) {
  const ref = useRef<THREE.Group>(null)
  const look = lookOf(item.product.id)
  const startZ = useRef(-2.1)
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    const k = 1 - Math.pow(0.001, dt)
    const tz = scanning ? SCANNER_Z : z
    const ty = COUNTER_Y + 0.008 + (scanning ? 0.05 : 0)
    if (startZ.current) {
      g.position.z = startZ.current
      startZ.current = 0
    }
    g.position.z += (tz - g.position.z) * k
    g.position.y += (ty - g.position.y) * k
  })
  const copies = Math.min(item.qty, 3)
  return (
    <group ref={ref} position={[BELT_X, COUNTER_Y + 0.008, -2.1]} onClick={onTap}>
      {/* невидимая увеличенная зона нажатия для пальца */}
      <mesh position={[0, 0.06, 0]} visible={false}>
        <boxGeometry args={[0.44, 0.2, Math.max(look.size[2] + 0.04, 0.12)]} />
      </mesh>
      {Array.from({ length: copies }, (_, c) => (
        <group key={c} position={[(c - (copies - 1) / 2) * Math.min(look.size[0] + 0.01, 0.13), 0, 0]}>
          <ProductMesh product={item.product} />
        </group>
      ))}
      <QtyTag qty={item.qty} y={look.size[1]} />
    </group>
  )
}

// ---------- пробитые товары ----------
export function BaggedItems() {
  const bagged = useCheckout((s) => s.bagged)
  const step = useCheckout((s) => s.step)
  const stornoUid = useCheckout((s) => s.customer?.stornoUid)
  return (
    <group>
      {bagged.map((it, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)
        const x = 0.15 + col * 0.2
        const z = -0.8 - (row % 4) * 0.18
        const y = COUNTER_Y + 0.005 + Math.floor(row / 4) * 0.12
        return (
          <PopIn key={it.uid} position={[x, y, z]}>
            <group scale={Math.min(1, 0.18 / Math.max(...lookOf(it.product.id).size))}>
              <ProductMesh product={it.product} />
            </group>
            {step === 'storno' && it.uid === stornoUid && <Pulse />}
          </PopIn>
        )
      })}
    </group>
  )
}

function PopIn({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current && ref.current.scale.x < 1) ref.current.scale.setScalar(Math.min(1, ref.current.scale.x + dt * 5))
  })
  return <group ref={ref} position={position} scale={0.01}>{children}</group>
}

function Pulse() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 6) * 0.15)
  })
  return (
    <mesh ref={ref} position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.09, 0.11, 24]} />
      <meshBasicMaterial color="#ffd400" />
    </mesh>
  )
}

// ---------- монитор кассы ----------
export function Monitor() {
  const lines = useCheckout((s) => s.lines)
  const entered = useCheckout((s) => s.entered)
  const changeOk = useCheckout((s) => s.changeOk)
  const counter = useCheckout((s) => s.counter)
  const amountDue = useCheckout((s) => s.amountDue)
  const { canvas, tex } = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 384
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return { canvas: c, tex: t }
  }, [])
  useEffect(() => {
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#0f1a14'
    ctx.fillRect(0, 0, 512, 384)
    ctx.fillStyle = '#7cfc9a'
    ctx.font = '22px ui-monospace, Menlo, monospace'
    const visible = lines.slice(-7)
    visible.forEach((l, i) => {
      ctx.globalAlpha = l.voided ? 0.4 : 1
      const label = `${l.qty > 1 ? `${l.qty}× ` : ''}${l.label}`.slice(0, 26)
      ctx.fillText(label, 16, 36 + i * 30)
      const p = l.kind === 'payback' ? '✓' : formatEuro(l.price, false)
      ctx.fillText(p, 496 - ctx.measureText(p).width, 36 + i * 30)
      if (l.voided) ctx.fillRect(16, 28 + i * 30, 480, 2)
    })
    ctx.globalAlpha = 1
    ctx.fillRect(16, 252, 480, 2)
    const due = amountDue()
    ctx.font = 'bold 44px ui-monospace, Menlo, monospace'
    ctx.fillText('SUMME', 16, 304)
    const t = formatEuro(due)
    ctx.fillText(t, 496 - ctx.measureText(t).width, 304)
    if (entered !== null) {
      ctx.font = 'bold 30px ui-monospace, Menlo, monospace'
      ctx.fillStyle = '#ffd400'
      const mental = getSettings().changeMode === 'mental' && !changeOk
      const short = entered < due
      const r = short ? formatEuro(due - entered) : mental ? '???' : formatEuro(entered - due)
      if (short) ctx.fillStyle = '#ff6b6b'
      ctx.fillText(short ? 'REST' : 'RÜCKGELD', 16, 354)
      ctx.fillText(r, 496 - ctx.measureText(r).width, 354)
    }
    tex.needsUpdate = true
  }, [lines, entered, changeOk, counter, canvas, tex, amountDue])
  return (
    <group position={[0.5, COUNTER_Y + 0.33, -0.42]} rotation={[-0.35, -0.35, 0]}>
      <mesh>
        <boxGeometry args={[0.36, 0.28, 0.03]} />
        <meshStandardMaterial color="#1d1f22" />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <planeGeometry args={[0.33, 0.25]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.22, -0.02]}>
        <cylinderGeometry args={[0.015, 0.015, 0.2, 8]} />
        <meshStandardMaterial color="#555" />
      </mesh>
    </group>
  )
}

// ---------- деньги покупателя на столе ----------
export function CounterMoney() {
  const counter = useCheckout((s) => s.counter)
  const notes = counter.filter((d) => d >= 500).sort((a, b) => b - a)
  const coins = counter.filter((d) => d < 500).sort((a, b) => b - a)
  return (
    <group position={[0.3, COUNTER_Y + 0.004, -1.55]}>
      {notes.map((d, i) => (
        <mesh key={`n${i}`} position={[i * 0.03, i * 0.002, i * 0.02]} rotation={[-Math.PI / 2, 0, 0.15 - i * 0.08]}>
          <planeGeometry args={[0.15, 0.075]} />
          <meshStandardMaterial map={noteTexture(d)} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {coins.map((d, i) => (
        <Coin key={`c${i}`} d={d} position={[-0.14 + (i % 4) * 0.035, 0.002, 0.06 + Math.floor(i / 4) * 0.035]} />
      ))}
    </group>
  )
}

function coinRadius(d: number) {
  return ({ 1: 0.008, 2: 0.0094, 5: 0.0106, 10: 0.0099, 20: 0.0111, 50: 0.0121, 100: 0.0116, 200: 0.0128 } as Record<number, number>)[d] ?? 0.011
}

export function Coin({ d, position }: { d: number; position: [number, number, number] }) {
  const r = coinRadius(d) * 1.4 // чуть крупнее реальности — для экрана телефона
  return (
    <group position={position}>
      <mesh position={[0, 0.0025, 0]}>
        <cylinderGeometry args={[r, r, 0.005, 20]} />
        <meshStandardMaterial color={d <= 5 ? '#b5652e' : d <= 50 ? '#cfa93a' : '#c9ccd1'} metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.0052, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r, 20]} />
        <meshStandardMaterial map={coinTexture(d)} metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  )
}

// ---------- кассовый ящик ----------
const NOTE_SLOTS = [5000, 2000, 1000, 500]
const COIN_SLOTS = [200, 100, 50, 20, 10, 5, 2, 1]

export function CashDrawer3D() {
  const open = useCheckout((s) => s.drawerOpen)
  const empty = useCheckout((s) => s.emptyDenoms)
  const take = useCheckout((s) => s.takeFromDrawer)
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (!ref.current) return
    const tz = open ? -0.02 : -0.42
    ref.current.position.z += (tz - ref.current.position.z) * (1 - Math.pow(0.0005, dt))
  })
  const W = 0.62
  return (
    <group>
      {/* корпус под столешницей */}
      <mesh position={[0.25, 0.79, -0.42]}>
        <boxGeometry args={[W + 0.06, 0.13, 0.46]} />
        <meshStandardMaterial color="#2a2d31" />
      </mesh>
      <group ref={ref} position={[0.25, 0.75, -0.42]}>
        <mesh position={[0, -0.03, 0]}>
          <boxGeometry args={[W, 0.06, 0.42]} />
          <meshStandardMaterial color="#1c1e21" />
        </mesh>
        {/* передняя ручка */}
        <mesh position={[0, 0.005, 0.215]}>
          <boxGeometry args={[W, 0.07, 0.015]} />
          <meshStandardMaterial color="#3d4248" />
        </mesh>
        {NOTE_SLOTS.map((d, i) => {
          const x = -W / 2 + W / 8 + i * (W / 4)
          return (
            <group key={d} position={[x, 0, -0.09]} onClick={(e) => { e.stopPropagation(); take(d) }}>
              <mesh position={[0, -0.002, 0]}>
                <boxGeometry args={[W / 4 - 0.01, 0.004, 0.2]} />
                <meshStandardMaterial color="#2f3337" />
              </mesh>
              {[0, 1, 2, 3].map((k) => (
                <mesh key={k} position={[0, 0.002 + k * 0.0015, -0.01 + k * 0.004]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                  <planeGeometry args={[0.17, W / 4 - 0.025]} />
                  <meshStandardMaterial map={noteTexture(d)} />
                </mesh>
              ))}
              {open && <sprite position={[0, 0.03, 0.09]} scale={[0.11, 0.04, 1]}>
                <spriteMaterial map={tagTexture(`${d / 100} €`, '#ffffff')} depthTest={false} />
              </sprite>}
            </group>
          )
        })}
        {COIN_SLOTS.map((d, i) => {
          const x = -W / 2 + W / 16 + i * (W / 8)
          const isEmpty = empty.includes(d)
          return (
            <group key={d} position={[x, 0, 0.11]} onClick={(e) => { e.stopPropagation(); take(d) }}>
              <mesh position={[0, -0.002, 0]}>
                <boxGeometry args={[W / 8 - 0.008, 0.004, 0.17]} />
                <meshStandardMaterial color={isEmpty ? '#3a1f1f' : '#2f3337'} />
              </mesh>
              {!isEmpty && [0, 1, 2, 3, 4].map((k) => <Coin key={k} d={d} position={[0, k * 0.005, -0.03 + (k % 2) * 0.012]} />)}
              {open && <sprite position={[0, 0.035, 0.07]} scale={[0.07, 0.026, 1]}>
                <spriteMaterial map={isEmpty ? tagTexture('leer', '#c1121f') : tagTexture(d >= 100 ? `${d / 100}€` : `${d}ct`, '#ffd400')} depthTest={false} />
              </sprite>}
            </group>
          )
        })}
      </group>
    </group>
  )
}

// ---------- терминал для карт ----------
export function CardTerminal() {
  const msg = useCheckout((s) => s.terminalMsg)
  const step = useCheckout((s) => s.step)
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 160
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => {
    const c = tex.image as HTMLCanvasElement
    const ctx = c.getContext('2d')!
    ctx.fillStyle = msg.startsWith('❌') ? '#5a1010' : msg.startsWith('✅') ? '#0f4a24' : '#13202a'
    ctx.fillRect(0, 0, 256, 160)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 26px system-ui, sans-serif'
    ctx.textAlign = 'center'
    const text = step === 'terminal' || msg.startsWith('❌') || msg.startsWith('✅') ? msg.replace(/^[✅❌] /, '') : 'Willkommen'
    const words = text.split(' ')
    let line = ''
    let y = 60
    for (const w of words) {
      if (ctx.measureText(line + w).width > 230) {
        ctx.fillText(line, 128, y)
        line = ''
        y += 32
      }
      line += `${w} `
    }
    ctx.fillText(line, 128, y)
    tex.needsUpdate = true
  }, [msg, step, tex])
  return (
    <group position={[0.55, COUNTER_Y, -1.78]} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 0.05, 0]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[0.09, 0.025, 0.17]} />
        <meshStandardMaterial color="#202326" />
      </mesh>
      <mesh position={[0, 0.07, -0.045]} rotation={[-Math.PI / 2 + 0.5, 0, 0]}>
        <planeGeometry args={[0.075, 0.05]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}
