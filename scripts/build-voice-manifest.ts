// node scripts/build-voice-manifest.ts > voice-lines.json — список всех клипов для gen_voices.py
import { CUSTOMER_VOICE, COLLEAGUE_VOICE, VOICES, CASHIER_REF_VOICE, COLLEAGUE_VOICE_ID, customerClipId, cashierClipId, numberClipId } from '../src/data/voiceLines.ts'
import { CASHIER } from '../src/data/phrases.ts'
import { euroToGerman } from '../src/engine/germanNumbers.ts'
import { NUMBER_CLIPS } from '../src/data/numberClips.ts'

const out: { id: string; text: string; voice: string }[] = []
for (const v of VOICES) for (const [k, l] of Object.entries(CUSTOMER_VOICE)) out.push({ id: customerClipId(k, v), text: l.de, voice: v })
for (const [k, l] of Object.entries(COLLEAGUE_VOICE)) out.push({ id: `col-${k}`, text: l.de, voice: COLLEAGUE_VOICE_ID })
for (const p of Object.values(CASHIER)) {
  if (p.de.includes('{')) continue
  out.push({ id: cashierClipId(p.id), text: p.de, voice: CASHIER_REF_VOICE })
}
NUMBER_CLIPS.forEach((c, i) => out.push({ id: numberClipId(c), text: `Das macht ${euroToGerman(c)}.`, voice: VOICES[i % VOICES.length] }))
process.stdout.write(JSON.stringify(out, null, 1))
