// Распознавание речи прямо в браузере (Whisper, без сервера). Работает в отдельном потоке.
import { pipeline, env } from '@huggingface/transformers'

env.allowLocalModels = false

type Req = { id: number; audio: Float32Array }
let asr: ((audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>) | null = null
let loading: Promise<void> | null = null

function load() {
  if (!loading) {
    loading = (async () => {
      const device = (navigator as Navigator & { gpu?: unknown }).gpu ? 'webgpu' : 'wasm'
      asr = (await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', {
        device,
        dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
        progress_callback: (p: { status: string; progress?: number; file?: string }) => {
          if (p.status === 'progress' && p.file?.endsWith('.onnx')) self.postMessage({ type: 'progress', progress: p.progress ?? 0 })
        },
      })) as unknown as typeof asr
      self.postMessage({ type: 'ready' })
    })()
  }
  return loading
}

self.onmessage = async (e: MessageEvent<Req | { type: 'load' }>) => {
  try {
    if ('type' in e.data) {
      await load()
      return
    }
    await load()
    const out = await asr!(e.data.audio, { language: 'german', task: 'transcribe' })
    const text = Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text
    self.postMessage({ type: 'result', id: e.data.id, text: text.trim() })
  } catch (err) {
    self.postMessage({ type: 'error', id: 'id' in e.data ? e.data.id : -1, message: String(err) })
  }
}
