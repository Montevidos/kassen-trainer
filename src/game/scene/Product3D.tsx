import { useMemo } from 'react'
import * as THREE from 'three'
import type { Product } from '../../data/products'
import { lookOf } from '../looks'
import { labelTexture, tagTexture } from '../textures'

/** Один товар из простых форм. Начало координат — центр дна. */
export function ProductMesh({ product }: { product: Product }) {
  const look = lookOf(product.id)
  const [w, h, d] = look.size
  const label = useMemo(() => (look.label ? labelTexture(product.id, product.emoji, product.de, look.color) : null), [product.id])
  const col = look.color

  switch (look.shape) {
    case 'bottle':
      return (
        <group>
          <mesh position={[0, h * 0.36, 0]} castShadow>
            <cylinderGeometry args={[w / 2, w / 2, h * 0.72, 16]} />
            <meshStandardMaterial color={col} roughness={0.25} transparent opacity={product.id === 'wasser' || product.id === 'wodka' ? 0.75 : 1} />
          </mesh>
          <mesh position={[0, h * 0.4, 0]}>
            <cylinderGeometry args={[w / 2 + 0.002, w / 2 + 0.002, h * 0.28, 16, 1, true]} />
            <meshStandardMaterial map={label} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, h * 0.82, 0]}>
            <cylinderGeometry args={[w * 0.18, w / 2, h * 0.2, 12]} />
            <meshStandardMaterial color={col} roughness={0.25} />
          </mesh>
          <mesh position={[0, h * 0.96, 0]}>
            <cylinderGeometry args={[w * 0.2, w * 0.2, h * 0.08, 10]} />
            <meshStandardMaterial color="#d62828" />
          </mesh>
        </group>
      )
    case 'can':
      return (
        <group>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[w / 2, w / 2, h, 18]} />
            <meshStandardMaterial map={label} metalness={0.4} roughness={0.35} />
          </mesh>
          <mesh position={[0, h + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[w / 2, 18]} />
            <meshStandardMaterial color="#c9ccd1" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      )
    case 'tub':
      return (
        <group>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[w / 2, w * 0.42, h, 20]} />
            <meshStandardMaterial color={col} />
          </mesh>
          <mesh position={[0, h + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[w / 2, 20]} />
            <meshStandardMaterial map={label} />
          </mesh>
        </group>
      )
    case 'carton':
      return (
        <group>
          <mesh position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial attach="material-0" color={col} />
            <meshStandardMaterial attach="material-1" color={col} />
            <meshStandardMaterial attach="material-2" color={col} />
            <meshStandardMaterial attach="material-3" color={col} />
            <meshStandardMaterial attach="material-4" map={label} />
            <meshStandardMaterial attach="material-5" color={col} />
          </mesh>
          <mesh position={[0, h + w * 0.18, 0]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[w * 0.5, w * 0.5, d * 0.98]} />
            <meshStandardMaterial color={col} />
          </mesh>
        </group>
      )
    case 'sphere':
      return (
        <mesh position={[0, h / 2, 0]} scale={[w / h, 1, d / h]}>
          <sphereGeometry args={[h / 2, 16, 12]} />
          <meshStandardMaterial color={col} roughness={0.45} />
        </mesh>
      )
    case 'long':
      return (
        <mesh position={[0, h / 2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[h / 2, w - h, 6, 12]} />
          <meshStandardMaterial color={col} roughness={0.6} />
        </mesh>
      )
    case 'bunch':
      return (
        <group>
          {[-0.03, 0, 0.03].map((z, i) => (
            <mesh key={i} position={[0, 0.025, z]} rotation={[0, 0.25 * (i - 1), Math.PI / 2 + 0.25]}>
              <capsuleGeometry args={[0.018, w * 0.8, 4, 8]} />
              <meshStandardMaterial color={col} roughness={0.6} />
            </mesh>
          ))}
        </group>
      )
    case 'bread':
      return product.id === 'brezel' ? (
        <mesh position={[0, h / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[w * 0.33, h * 0.5, 8, 18]} />
          <meshStandardMaterial color={col} roughness={0.7} />
        </mesh>
      ) : (
        <mesh position={[0, h / 2, 0]} scale={[w / h, 1, d / h]}>
          <sphereGeometry args={[h / 2, 14, 10]} />
          <meshStandardMaterial color={col} roughness={0.8} />
        </mesh>
      )
    case 'paper':
      return (
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0.2]}>
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial map={tagTexture('Pfand', '#ffffff')} side={THREE.DoubleSide} />
        </mesh>
      )
    default: {
      // box / bag / pack / tray — прямоугольник с этикеткой сверху
      const soft = look.shape === 'bag' || look.shape === 'pack'
      return (
        <mesh position={[0, h / 2, 0]} castShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial attach="material-0" color={col} roughness={soft ? 0.8 : 0.5} />
          <meshStandardMaterial attach="material-1" color={col} roughness={soft ? 0.8 : 0.5} />
          <meshStandardMaterial attach="material-2" map={label} color={label ? '#ffffff' : col} />
          <meshStandardMaterial attach="material-3" color={col} />
          <meshStandardMaterial attach="material-4" map={label} color={label ? '#ffffff' : col} />
          <meshStandardMaterial attach="material-5" color={col} />
        </mesh>
      )
    }
  }
}

/** Плашка «×6» над товаром. */
export function QtyTag({ qty, y }: { qty: number; y: number }) {
  if (qty <= 1) return null
  return (
    <sprite position={[0, y + 0.06, 0]} scale={[0.09, 0.034, 1]}>
      <spriteMaterial map={tagTexture(`×${qty}`)} depthTest={false} />
    </sprite>
  )
}
