import * as THREE from 'three'

const cache = new Map<string, THREE.CanvasTexture>()

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  draw(ctx)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

function contrast(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
  return l > 150 ? '#1f2328' : '#ffffff'
}

/** Этикетка товара: эмодзи + короткое название. */
export function labelTexture(id: string, emoji: string, name: string, bg: string) {
  return make(`lbl-${id}`, 256, 256, (ctx) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.beginPath()
    ctx.roundRect(14, 14, 228, 228, 28)
    ctx.fill()
    ctx.font = '120px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 128, 105)
    ctx.fillStyle = '#1f2328'
    ctx.font = 'bold 30px system-ui, sans-serif'
    const short = name.length > 14 ? name.split(' ')[0].slice(0, 13) : name
    ctx.fillText(short, 128, 205)
  })
}

/** Купюра евро: цвет и крупный номинал. */
export function noteTexture(d: number) {
  const colors: Record<number, string> = { 500: '#9ea7a0', 1000: '#e57373', 2000: '#5b9bd5', 5000: '#f4a742', 10000: '#5bb36b', 20000: '#d8b24a', 50000: '#9575cd' }
  return make(`note-${d}`, 256, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 128)
    g.addColorStop(0, colors[d])
    g.addColorStop(1, '#ffffff')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 128)
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, 250, 122)
    ctx.fillStyle = '#1f2328'
    ctx.font = 'bold 64px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${d / 100}`, 92, 66)
    ctx.font = 'bold 36px system-ui, sans-serif'
    ctx.fillText('EURO', 196, 66)
  })
}

/** Верх монеты: номинал. */
export function coinTexture(d: number) {
  const copper = d <= 5
  const gold = d >= 10 && d <= 50
  return make(`coin-${d}`, 128, 128, (ctx) => {
    ctx.fillStyle = copper ? '#c46a32' : gold ? '#d8b23c' : d === 100 ? '#c9ccd1' : '#e4c55a'
    ctx.beginPath()
    ctx.arc(64, 64, 64, 0, Math.PI * 2)
    ctx.fill()
    if (d >= 100) {
      ctx.fillStyle = d === 100 ? '#e4c55a' : '#c9ccd1'
      ctx.beginPath()
      ctx.arc(64, 64, 44, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#1f2328'
    ctx.font = 'bold 46px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(d >= 100 ? `${d / 100}€` : `${d}`, 64, 68)
  })
}

/** Подпись-«ценник» над ячейкой ящика / количество. */
export function tagTexture(text: string, bg = '#ffd400', fg?: string) {
  return make(`tag-${text}-${bg}`, 256, 96, (ctx) => {
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(0, 0, 256, 96, 22)
    ctx.fill()
    ctx.fillStyle = fg ?? contrast(bg)
    ctx.font = 'bold 54px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 52)
  })
}

/** Полосы ленты транспортёра (текстура с повтором). */
export function beltTexture() {
  const t = make('belt', 64, 64, (ctx) => {
    ctx.fillStyle = '#26282b'
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = '#303338'
    for (let y = 0; y < 64; y += 8) ctx.fillRect(0, y, 64, 3)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 14)
  return t
}

/** Плитка пола магазина. */
export function floorTexture() {
  const t = make('floor', 128, 128, (ctx) => {
    ctx.fillStyle = '#d9d4c7'
    ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = '#c4beae'
    ctx.lineWidth = 3
    ctx.strokeRect(0, 0, 128, 128)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(16, 16)
  return t
}
