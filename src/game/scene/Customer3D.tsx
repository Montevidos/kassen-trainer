import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCheckout } from '../checkoutStore'
import { onSpeaking } from '../../speech/voice'
import { noteTexture, tagTexture } from '../textures'
import type { Look } from '../../engine/customer'

const STAND: [number, number, number] = [0.12, 0, -2.4]

/** Стилизованный покупатель из простых форм: подходит, говорит, протягивает карту/деньги, уходит. */
export function Customer3D() {
  const customer = useCheckout((s) => s.customer)
  const phase = useCheckout((s) => s.phase)
  const hand = useCheckout((s) => s.hand)
  const scanPayback = useCheckout((s) => s.scanPayback)
  const root = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const mouth = useRef<THREE.Mesh>(null)
  const head = useRef<THREE.Group>(null)
  const [talking, setTalking] = useState(false)
  useEffect(() => onSpeaking(setTalking), [])

  // новый покупатель появляется слева
  const lastId = useRef<number | null>(null)
  useFrame(({ clock }, dt) => {
    const g = root.current
    if (!g || !customer) return
    if (lastId.current !== customer.id) {
      lastId.current = customer.id
      g.position.set(-3.2, 0, STAND[2])
    }
    const tx = phase === 'leaving' ? 3.5 : phase === 'away' ? -3.2 : STAND[0]
    const dx = tx - g.position.x
    const moving = Math.abs(dx) > 0.02
    g.position.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 1.6)
    g.rotation.y = moving ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) * 0.8 : g.rotation.y * (1 - Math.min(1, dt * 6))
    const t = clock.elapsedTime
    const swing = moving ? Math.sin(t * 9) * 0.5 : 0
    if (legL.current) legL.current.rotation.x = swing
    if (legR.current) legR.current.rotation.x = -swing
    if (armL.current) armL.current.rotation.x = -swing * 0.6
    g.position.y = moving ? Math.abs(Math.sin(t * 9)) * 0.03 : Math.sin(t * 1.5) * 0.004
    // правая рука тянется через стол, когда что-то протягивает
    if (armR.current) {
      const target = hand ? -1.25 : moving ? swing * 0.6 : 0
      armR.current.rotation.x += (target - armR.current.rotation.x) * Math.min(1, dt * 6)
    }
    if (mouth.current) mouth.current.scale.y = talking ? 0.6 + Math.abs(Math.sin(t * 16)) * 1.6 : 0.5
    if (head.current) head.current.rotation.z = talking ? Math.sin(t * 3) * 0.04 : 0
  })

  if (!customer) return null
  const look = customer.persona.look
  const h = look.height
  return (
    <group ref={root} position={[-3.2, 0, STAND[2]]}>
      <Body look={look} h={h} legL={legL} legR={legR} armL={armL} armR={armR} head={head} mouth={mouth}
        handItem={hand} onHandTap={() => hand === 'payback' || hand === 'phone' ? scanPayback() : undefined} />
    </group>
  )
}

function Body({ look, h, legL, legR, armL, armR, head, mouth, handItem, onHandTap }: {
  look: Look; h: number
  legL: React.RefObject<THREE.Group | null>; legR: React.RefObject<THREE.Group | null>
  armL: React.RefObject<THREE.Group | null>; armR: React.RefObject<THREE.Group | null>
  head: React.RefObject<THREE.Group | null>; mouth: React.RefObject<THREE.Mesh | null>
  handItem: string | null; onHandTap: () => void
}) {
  const hip = h * 0.5
  const shoulder = h * 0.8
  const headY = h * 0.9
  const hr = h * 0.068
  const armLen = h * 0.36
  return (
    <group>
      {/* ноги */}
      {[[-0.07, legL], [0.07, legR]].map(([x, ref]) => (
        <group key={String(x)} ref={ref as React.RefObject<THREE.Group>} position={[x as number, hip, 0]}>
          <mesh position={[0, -hip / 2, 0]}>
            <capsuleGeometry args={[0.055, hip - 0.1, 4, 8]} />
            <meshStandardMaterial color={look.pants} />
          </mesh>
        </group>
      ))}
      {/* туловище */}
      <mesh position={[0, (hip + shoulder) / 2, 0]}>
        <capsuleGeometry args={[0.15, shoulder - hip - 0.12, 6, 12]} />
        <meshStandardMaterial color={look.shirt} roughness={0.8} />
      </mesh>
      {/* руки */}
      <group ref={armL} position={[-0.2, shoulder, 0]}>
        <mesh position={[0, -armLen / 2, 0]}>
          <capsuleGeometry args={[0.045, armLen - 0.09, 4, 8]} />
          <meshStandardMaterial color={look.shirt} />
        </mesh>
        <mesh position={[0, -armLen, 0]}>
          <sphereGeometry args={[0.045, 10, 8]} />
          <meshStandardMaterial color={look.skin} />
        </mesh>
      </group>
      <group ref={armR} position={[0.2, shoulder, 0]}>
        <mesh position={[0, -armLen / 2, 0]}>
          <capsuleGeometry args={[0.045, armLen - 0.09, 4, 8]} />
          <meshStandardMaterial color={look.shirt} />
        </mesh>
        <mesh position={[0, -armLen, 0]}>
          <sphereGeometry args={[0.045, 10, 8]} />
          <meshStandardMaterial color={look.skin} />
        </mesh>
        {handItem && <HandItem kind={handItem} y={-armLen - 0.03} onTap={onHandTap} />}
      </group>
      {/* шея и голова */}
      <mesh position={[0, shoulder + 0.03, 0]}>
        <cylinderGeometry args={[0.04, 0.045, 0.08, 10]} />
        <meshStandardMaterial color={look.skin} />
      </mesh>
      <group ref={head} position={[0, headY, 0]}>
        <mesh>
          <sphereGeometry args={[hr, 20, 16]} />
          <meshStandardMaterial color={look.skin} roughness={0.7} />
        </mesh>
        {/* глаза */}
        {[-0.035, 0.035].map((x) => (
          <mesh key={x} position={[x, hr * 0.15, hr * 0.92]}>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshStandardMaterial color="#1b1b1b" />
          </mesh>
        ))}
        {/* рот */}
        <mesh ref={mouth} position={[0, -hr * 0.42, hr * 0.92]}>
          <boxGeometry args={[0.04, 0.012, 0.01]} />
          <meshStandardMaterial color="#7a2e2e" />
        </mesh>
        {look.glasses && [-0.035, 0.035].map((x) => (
          <mesh key={x} position={[x, hr * 0.15, hr * 0.97]}>
            <torusGeometry args={[0.02, 0.004, 6, 16]} />
            <meshStandardMaterial color="#222" />
          </mesh>
        ))}
        {look.beard && (
          <mesh position={[0, -hr * 0.55, hr * 0.55]}>
            <sphereGeometry args={[hr * 0.55, 12, 10]} />
            <meshStandardMaterial color={look.hair} roughness={1} />
          </mesh>
        )}
        <Hair look={look} r={hr} />
      </group>
    </group>
  )
}

function Hair({ look, r }: { look: Look; r: number }) {
  switch (look.hairStyle) {
    case 'bald':
      return null
    case 'cap':
      return (
        <group>
          <mesh position={[0, r * 0.35, 0]}>
            <sphereGeometry args={[r * 1.04, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={look.shirt} />
          </mesh>
          <mesh position={[0, r * 0.4, r * 0.85]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[r * 1.4, 0.01, r * 0.8]} />
            <meshStandardMaterial color={look.shirt} />
          </mesh>
        </group>
      )
    case 'long':
      return (
        <group>
          <mesh position={[0, r * 0.15, -r * 0.1]}>
            <sphereGeometry args={[r * 1.08, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.7]} />
            <meshStandardMaterial color={look.hair} roughness={0.9} />
          </mesh>
          <mesh position={[0, -r * 0.9, -r * 0.45]}>
            <boxGeometry args={[r * 2, r * 1.8, r * 0.6]} />
            <meshStandardMaterial color={look.hair} roughness={0.9} />
          </mesh>
        </group>
      )
    case 'bun':
      return (
        <group>
          <mesh position={[0, r * 0.12, -r * 0.05]}>
            <sphereGeometry args={[r * 1.06, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={look.hair} roughness={0.9} />
          </mesh>
          <mesh position={[0, r * 0.9, -r * 0.5]}>
            <sphereGeometry args={[r * 0.45, 12, 10]} />
            <meshStandardMaterial color={look.hair} roughness={0.9} />
          </mesh>
        </group>
      )
    default:
      return (
        <mesh position={[0, r * 0.2, -r * 0.05]}>
          <sphereGeometry args={[r * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2.2]} />
          <meshStandardMaterial color={look.hair} roughness={0.9} />
        </mesh>
      )
  }
}

/** Что покупатель держит в руке. Карта Payback / телефон — можно тапнуть, чтобы отсканировать. */
function HandItem({ kind, y, onTap }: { kind: string; y: number; onTap: () => void }) {
  const tex =
    kind === 'payback' ? tagTexture('PAYBACK', '#0046ad', '#ffffff')
      : kind === 'phone' ? tagTexture('QR ▦', '#ffffff', '#111111')
        : kind === 'id' ? tagTexture('AUSWEIS', '#cfe8d8', '#1f2328')
          : kind === 'card' ? tagTexture('GIROCARD', '#e9c46a', '#1f2328')
            : kind === 'money' ? noteTexture(2000)
              : tagTexture('€', '#ffd400')
  const size: [number, number] = kind === 'phone' ? [0.075, 0.15] : [0.13, 0.08]
  return (
    <group position={[0, y, 0.04]} rotation={[Math.PI / 2 - 0.3, 0, 0]}
      onClick={(e) => { e.stopPropagation(); onTap() }}>
      <mesh>
        <boxGeometry args={[size[0], size[1], 0.006]} />
        <meshStandardMaterial color={kind === 'phone' ? '#111' : '#ffffff'} />
      </mesh>
      <mesh position={[0, 0, -0.0035]} rotation={[Math.PI, 0, 0]}>
        <planeGeometry args={[size[0] * 0.95, size[1] * (kind === 'phone' ? 0.5 : 0.95)]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {/* увеличенная зона нажатия */}
      <mesh visible={false}>
        <boxGeometry args={[0.3, 0.3, 0.2]} />
      </mesh>
    </group>
  )
}
