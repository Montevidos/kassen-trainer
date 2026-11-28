import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { useCheckout } from './checkoutStore'
import { CameraRig, StoreBackdrop, CounterAndBelt, BeltItems, BaggedItems, Monitor, CounterMoney, CashDrawer3D, CardTerminal } from './scene/Checkout'
import { Customer3D } from './scene/Customer3D'
import { BottomPanel, DialogueBubble, ReceiptChip, Summary } from './hud/Panels'
import { playClip, stopVoice, unlockAudio } from '../speech/voice'
import type { ForcedScenario } from '../engine/customer'

export function GameScreen({ onBack, forced, count, title }: { onBack: () => void; forced?: ForcedScenario; count?: number; title?: string }) {
  const step = useCheckout((s) => s.step)
  const idx = useCheckout((s) => s.idx)
  const total = useCheckout((s) => s.total)
  const saidSeq = useCheckout((s) => s.saidSeq)

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __kt: typeof useCheckout }).__kt = useCheckout
    unlockAudio()
    useCheckout.getState().startShift({ forced, count })
    return () => {
      stopVoice()
      useCheckout.setState((s) => ({ token: s.token + 1, customer: null, phase: 'away', step: 'arrive' }))
    }
  }, [forced, count])

  // голос покупателя
  useEffect(() => {
    const s = useCheckout.getState()
    if (!s.said) return
    const p = s.customer?.persona
    void playClip(s.said.clip, s.said.de, { pitch: s.said.who === 'colleague' ? 1.1 : p?.pitch, voiceIndex: p?.voiceIndex })
  }, [saidSeq])

  const quit = () => {
    if (step === 'summary' || confirm('Закончить смену? Прогресс этой смены не сохранится.')) onBack()
  }

  return (
    <div className="fixed inset-0 bg-[#cfd8dc] overflow-hidden select-none">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0.06, 2.4, 0.7], fov: 60, near: 0.05, far: 40 }} gl={{ antialias: true }}>
        <color attach="background" args={['#e9e4da']} />
        <fog attach="fog" args={['#e9e4da', 6, 14]} />
        <hemisphereLight args={['#ffffff', '#b0a898', 1.1]} />
        <directionalLight position={[1.5, 4, 1.5]} intensity={1.4} />
        <Suspense fallback={null}>
          <CameraRig />
          <StoreBackdrop />
          <CounterAndBelt />
          <BeltItems />
          <BaggedItems />
          <Monitor />
          <CounterMoney />
          <CashDrawer3D />
          <CardTerminal />
          <Customer3D />
        </Suspense>
      </Canvas>

      {/* верх */}
      <div className="absolute top-0 inset-x-0 safe-top pointer-events-none">
        <div className="flex items-center gap-2 px-2 pt-2">
          <button onClick={quit} className="pointer-events-auto w-10 h-10 rounded-full bg-black/55 text-white text-xl backdrop-blur" aria-label="Выйти">✕</button>
          <div className="pointer-events-auto rounded-full bg-black/55 text-white text-sm px-3 py-1.5 backdrop-blur font-semibold truncate max-w-[45%]">
            {title ?? 'Смена'} · 👥 {Math.min(idx + 1, total)}/{total}
          </div>
          <div className="flex-1" />
          <ReceiptChip />
        </div>
      </div>

      {/* низ */}
      {step === 'summary' ? (
        <Summary onBack={onBack} />
      ) : (
        <div className="absolute bottom-0 inset-x-0 safe-bottom pointer-events-none">
          <div className="max-w-lg mx-auto px-2 pointer-events-auto space-y-1.5">
            <DialogueBubble />
            <BottomPanel />
          </div>
        </div>
      )}
    </div>
  )
}
