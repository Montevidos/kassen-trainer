// Доступ к микрофону, индикатор громкости и запись одной фразы (для Whisper).

export type MicError = 'denied' | 'notfound' | 'busy' | 'insecure' | 'other'

export function micErrorText(e: MicError): string {
  switch (e) {
    case 'denied':
      return 'Доступ к микрофону запрещён. В Chrome нажми значок слева от адреса сайта → «Микрофон» → «Разрешить» и обнови страницу. На Mac ещё проверь: Системные настройки → Конфиденциальность и безопасность → Микрофон → включи Google Chrome.'
    case 'notfound':
      return 'Микрофон не найден. Подключи микрофон или наушники с микрофоном.'
    case 'busy':
      return 'Микрофон занят другой программой (Zoom, Teams, FaceTime…). Закрой её и попробуй снова.'
    case 'insecure':
      return 'Микрофон работает только на https-сайте.'
    default:
      return 'Не удалось включить микрофон.'
  }
}

let stream: MediaStream | null = null

export async function getMic(): Promise<MediaStream> {
  if (stream && stream.getAudioTracks().some((t) => t.readyState === 'live')) return stream
  if (!window.isSecureContext) throw 'insecure' as MicError
  if (!navigator.mediaDevices?.getUserMedia) throw 'other' as MicError
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    return stream
  } catch (err) {
    const name = (err as DOMException)?.name
    throw (name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'notfound' : name === 'NotReadableError' ? 'busy' : 'other') as MicError
  }
}

export function releaseMic() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

/** Уровень громкости 0..1 в колбэк, пока не вызовут stop. */
export async function watchLevel(onLevel: (v: number) => void): Promise<() => void> {
  const s = await getMic()
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(s)
  const an = ctx.createAnalyser()
  an.fftSize = 1024
  src.connect(an)
  const buf = new Float32Array(an.fftSize)
  let raf = 0
  const tick = () => {
    an.getFloatTimeDomainData(buf)
    let sumSq = 0
    for (const x of buf) sumSq += x * x
    onLevel(Math.min(1, Math.sqrt(sumSq / buf.length) * 6))
    raf = requestAnimationFrame(tick)
  }
  tick()
  return () => {
    cancelAnimationFrame(raf)
    void ctx.close()
  }
}

/**
 * Записывает одну фразу: ждёт начала речи, останавливается после ~1 с тишины (макс. 7 с).
 * Возвращает моно 16 кГц для Whisper или null, если речи не было.
 */
export async function recordUtterance(onLevel?: (v: number) => void): Promise<Float32Array | null> {
  const s = await getMic()
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(s)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []
  const sr = ctx.sampleRate
  let spoke = false
  let silentFor = 0
  let total = 0
  const started = performance.now()
  return new Promise((resolve) => {
    const finish = async () => {
      proc.disconnect()
      src.disconnect()
      await ctx.close()
      if (!spoke) return resolve(null)
      const len = chunks.reduce((a, c) => a + c.length, 0)
      const all = new Float32Array(len)
      let o = 0
      for (const c of chunks) {
        all.set(c, o)
        o += c.length
      }
      // ресемплинг в 16 кГц
      const off = new OfflineAudioContext(1, Math.ceil((len * 16000) / sr), 16000)
      const b = off.createBuffer(1, len, sr)
      b.copyToChannel(all, 0)
      const bs = off.createBufferSource()
      bs.buffer = b
      bs.connect(off.destination)
      bs.start()
      const r = await off.startRendering()
      resolve(r.getChannelData(0).slice())
    }
    proc.onaudioprocess = (e) => {
      const d = new Float32Array(e.inputBuffer.getChannelData(0))
      let sumSq = 0
      for (const x of d) sumSq += x * x
      const rms = Math.sqrt(sumSq / d.length)
      onLevel?.(Math.min(1, rms * 6))
      const loud = rms > 0.02
      if (loud) {
        spoke = true
        silentFor = 0
      } else if (spoke) silentFor += d.length / sr
      if (spoke || chunks.length < 3) chunks.push(d)
      if (!spoke && chunks.length > 3) chunks.shift()
      total += d.length / sr
      const elapsed = (performance.now() - started) / 1000
      if ((spoke && silentFor > 1.0) || total > 7 || (!spoke && elapsed > 5)) {
        proc.onaudioprocess = null
        void finish()
      }
    }
    src.connect(proc)
    proc.connect(ctx.destination)
  })
}
