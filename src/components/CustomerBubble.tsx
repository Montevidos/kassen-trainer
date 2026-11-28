import { useEffect, useState } from 'react'
import { speak } from '../speech/tts'
import { getSettings } from '../store/storage'
import type { Persona } from '../engine/customer'

interface Props {
  persona: Persona
  de: string
  ru?: string
  /** Произнести автоматически при появлении. */
  auto?: boolean
}

export function CustomerBubble({ persona, de, ru, auto = true }: Props) {
  const [showRu, setShowRu] = useState(getSettings().showRu)
  const say = () => speak(de, { rate: getSettings().rate, pitch: persona.pitch, voiceIndex: persona.voiceIndex })
  useEffect(() => {
    if (auto && getSettings().sound) say()
    setShowRu(getSettings().showRu)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [de])
  return (
    <div className="flex gap-2 items-start slide-in">
      <div className="text-4xl leading-none select-none" title={persona.name}>{persona.emoji}</div>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] text-stone-500 mb-0.5">{persona.name}</div>
        <div className="relative bg-white rounded-2xl rounded-tl-sm border border-stone-200 shadow-sm px-3 py-2">
          <div className="flex gap-2 items-start">
            <p className="flex-1 font-semibold text-[17px] leading-snug">{de}</p>
            <button onClick={say} className="text-xl -mr-1 -mt-0.5 w-8 h-8 rounded-full active:bg-stone-100" aria-label="Повторить">🔊</button>
          </div>
          {ru && (showRu ? (
            <p className="text-sm text-stone-500 mt-0.5">{ru}</p>
          ) : (
            <button onClick={() => setShowRu(true)} className="text-xs text-sky-700 mt-0.5">показать перевод</button>
          ))}
        </div>
      </div>
    </div>
  )
}
