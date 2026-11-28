import { PRODUCTS, ASK_ITEMS, type Product } from '../data/products'
import { chance, pick, rand, type Rng } from './money'
import type { VoiceId } from '../data/voiceLines'

export interface BasketItem {
  uid: string
  product: Product
  qty: number // одинаковые штуки, лежащие вместе (6 × вода)
  weightG?: number // для весовых товаров
}

export type CustomerEvent = 'wo' | 'faster' | 'forgot' | 'tuete'

export interface Look {
  skin: string
  hair: string
  shirt: string
  pants: string
  height: number // метры
  hairStyle: 'short' | 'long' | 'bald' | 'bun' | 'cap'
  glasses?: boolean
  beard?: boolean
}

export interface Persona {
  name: string
  emoji: string
  pitch: number
  voiceIndex: number
  voice: VoiceId
  look: Look
  greeting: string // id реплики из CUSTOMER_VOICE
}

export interface Customer {
  id: number
  persona: Persona
  items: BasketItem[]
  wantsTuete: boolean
  payback: 'card' | 'app' | null
  pay: 'cash' | 'card'
  cardDeclined: boolean
  cashback: number // центы, снять наличные при оплате картой
  pfandbon: number // центы (0 — нет)
  stornoUid: string | null // какой товар покупатель передумает брать
  event: CustomerEvent | null
  askItem: (typeof ASK_ITEMS)[number] | null
  birth: Date | null // дата рождения в удостоверении (если есть товары 16+/18+)
  wantsBon: boolean
  shortCoins: boolean // в кассе кончились мелкие монеты
}

const ADULTS: Omit<Persona, 'greeting'>[] = [
  { name: 'Frau Becker', emoji: '👵', pitch: 1.2, voiceIndex: 0, voice: 'F1', look: { skin: '#f1c9a5', hair: '#d8d8d8', shirt: '#8e5a9e', pants: '#3b3b4f', height: 1.6, hairStyle: 'bun', glasses: true } },
  { name: 'Herr Schmidt', emoji: '👨‍🦳', pitch: 0.8, voiceIndex: 1, voice: 'M1', look: { skin: '#eac0a0', hair: '#cfcfcf', shirt: '#4f6d8f', pants: '#5a4a3a', height: 1.76, hairStyle: 'short', glasses: true } },
  { name: 'Frau Yılmaz', emoji: '👩', pitch: 1.1, voiceIndex: 0, voice: 'F2', look: { skin: '#c99a73', hair: '#2b1d14', shirt: '#d9534f', pants: '#2f3e5c', height: 1.64, hairStyle: 'long' } },
  { name: 'Herr Weber', emoji: '🧔', pitch: 0.85, voiceIndex: 1, voice: 'M2', look: { skin: '#e8b996', hair: '#6b4426', shirt: '#2e7d4f', pants: '#2b2b2b', height: 1.82, hairStyle: 'short', beard: true } },
  { name: 'Frau Nowak', emoji: '👩‍🦰', pitch: 1.05, voiceIndex: 2, voice: 'F1', look: { skin: '#f3cfb3', hair: '#b5532a', shirt: '#f0ad4e', pants: '#40516b', height: 1.68, hairStyle: 'long' } },
  { name: 'Herr Fischer', emoji: '👨‍💼', pitch: 0.9, voiceIndex: 3, voice: 'M1', look: { skin: '#deb08c', hair: '#2a2a2a', shirt: '#1f3b63', pants: '#22252b', height: 1.8, hairStyle: 'short' } },
  { name: 'Frau Schulz', emoji: '👩‍🍼', pitch: 1.15, voiceIndex: 2, voice: 'F2', look: { skin: '#f0c4a2', hair: '#e2c068', shirt: '#5bc0de', pants: '#4a4a4a', height: 1.66, hairStyle: 'bun' } },
  { name: 'Herr Klein', emoji: '👷', pitch: 0.75, voiceIndex: 1, voice: 'M2', look: { skin: '#d7a27c', hair: '#3a2a1a', shirt: '#ff8c1a', pants: '#2c3e50', height: 1.78, hairStyle: 'cap' } },
]
const YOUNG: Omit<Persona, 'greeting'>[] = [
  { name: 'Jonas Becker', emoji: '🧑', pitch: 1.0, voiceIndex: 3, voice: 'M2', look: { skin: '#f0c8a8', hair: '#7a5230', shirt: '#222222', pants: '#3d5a80', height: 1.8, hairStyle: 'short' } },
  { name: 'Lea Wagner', emoji: '👧', pitch: 1.3, voiceIndex: 0, voice: 'F1', look: { skin: '#f6d2b8', hair: '#e9c46a', shirt: '#e76f51', pants: '#264653', height: 1.65, hairStyle: 'long' } },
  { name: 'Finn Hoffmann', emoji: '👦', pitch: 1.1, voiceIndex: 1, voice: 'M1', look: { skin: '#eec1a0', hair: '#4a3020', shirt: '#2a9d8f', pants: '#1d3557', height: 1.72, hairStyle: 'cap' } },
]
const GREETINGS = ['hallo', 'guten_tag', 'moin', 'hallo_gt', 'morgen']

const LEVEL = {
  1: { items: [2, 5], plu: 0, pfand: 0.2, multi: 0.1, age: 0, card: 0.25, payback: 0.3, events: 0, storno: 0, pfandbon: 0, declined: 0, cashback: 0, tuete: 0.2 },
  2: { items: [3, 9], plu: 0.5, pfand: 0.4, multi: 0.3, age: 0.2, card: 0.4, payback: 0.45, events: 0.25, storno: 0.1, pfandbon: 0.15, declined: 0.05, cashback: 0.1, tuete: 0.3 },
  3: { items: [5, 14], plu: 0.7, pfand: 0.5, multi: 0.4, age: 0.35, card: 0.45, payback: 0.5, events: 0.5, storno: 0.25, pfandbon: 0.25, declined: 0.15, cashback: 0.25, tuete: 0.35 },
} as const

let uidCounter = 0
const uid = () => `i${++uidCounter}`

export type MoneyTrick = 'tooLittle' | 'claimsExact' | 'coinPile' | 'wantsCoins' | 'split' | 'complaint'
export type ForcedScenario =
  | MoneyTrick | 'exchange' | 'shortCoins' | 'age' | 'ageMinor' | 'storno' | 'pfandbon'
  | 'cashback' | 'declined' | 'bigNote' | 'coins' | 'plu' | 'wo' | 'forgot'

/** Возраст в полных годах на дату today. */
export function ageOn(birth: Date, today = new Date()): number {
  let a = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) a--
  return a
}

/** Дата рождения: «ровно на границе» — день рождения вчера или завтра. */
function birthFor(rng: Rng, requiredAge: number, minor: boolean): Date {
  const today = new Date()
  if (!minor && chance(rng, 0.6)) {
    const age = rand(rng, 25, 75)
    return new Date(today.getFullYear() - age, rand(rng, 0, 11), rand(rng, 1, 28))
  }
  // около границы
  const d = new Date(today)
  d.setFullYear(today.getFullYear() - requiredAge)
  const shift = minor ? rand(rng, 1, 40) : -rand(rng, 0, 60) // minor: день рождения ещё не наступил
  d.setDate(d.getDate() + shift)
  return d
}

export function generateCustomer(id: number, level: 1 | 2 | 3, rng: Rng, forced?: ForcedScenario): Customer {
  const L = LEVEL[level]
  const pool = PRODUCTS.filter((p) => {
    if (p.plu && !(chance(rng, L.plu) || forced === 'plu')) return false
    if (p.age && !(chance(rng, L.age) || forced === 'age' || forced === 'ageMinor')) return false
    if (p.pfand && !chance(rng, L.pfand + 0.3)) return false
    return true
  })
  const n = rand(rng, L.items[0], L.items[1])
  const items: BasketItem[] = []
  const used = new Set<string>()
  for (let i = 0; i < n * 3 && items.length < n; i++) {
    const p = pick(rng, pool)
    if (used.has(p.id)) continue
    used.add(p.id)
    const multi = !p.perKg && (p.pfand || p.plu || p.cat === 'kuehl') && chance(rng, L.multi)
    items.push({
      uid: uid(),
      product: p,
      qty: multi ? (p.id === 'wasser' ? 6 : p.id === 'broetchen' ? rand(rng, 4, 8) : rand(rng, 2, 4)) : 1,
      weightG: p.perKg ? rand(rng, 35, 160) * 10 : undefined,
    })
  }
  const needs = (pred: (p: Product) => boolean, fallbackId: string) => {
    if (!items.some((i) => pred(i.product))) {
      const p = PRODUCTS.find((x) => x.id === fallbackId)!
      items.splice(Math.floor(rng() * (items.length + 1)), 0, { uid: uid(), product: p, qty: 1, weightG: p.perKg ? 1240 : undefined })
    }
  }
  if (forced === 'age') needs((p) => !!p.age, pick(rng, ['wein', 'bier', 'wodka']))
  if (forced === 'ageMinor') needs((p) => !!p.age, pick(rng, ['wodka', 'zigaretten', 'bier']))
  if (forced === 'plu') needs((p) => !!p.plu, pick(rng, ['bananen', 'broetchen', 'gurke']))
  if (forced === 'split') {
    needs((p) => p.id === 'kaffee', 'kaffee')
    needs((p) => p.id === 'haehnchen', 'haehnchen')
  }

  const ageItems = items.filter((i) => i.product.age)
  const requiredAge = Math.max(0, ...ageItems.map((i) => i.product.age!))
  const minor = requiredAge > 0 && (forced === 'ageMinor' || (forced !== 'age' && level === 3 && chance(rng, 0.3)))
  const birth = requiredAge ? birthFor(rng, requiredAge, minor) : null
  const young = birth ? ageOn(birth) < 26 : chance(rng, 0.15)
  const base = pick(rng, young ? YOUNG : ADULTS)

  const nonAge = items.filter((i) => !i.product.age)
  const wantsStorno = forced === 'storno' || (chance(rng, L.storno) && !forced)
  const stornoUid = wantsStorno && nonAge.length >= 2 ? pick(rng, nonAge).uid : null

  let pay: Customer['pay'] = chance(rng, L.card) ? 'card' : 'cash'
  if (forced === 'cashback' || forced === 'declined') pay = 'card'
  const cashTricks: (ForcedScenario | undefined)[] = ['bigNote', 'coins', 'shortCoins', 'tooLittle', 'claimsExact', 'coinPile', 'wantsCoins', 'complaint']
  if (cashTricks.includes(forced)) pay = 'cash'
  if (forced === 'split') pay = 'card'
  const cashback = forced === 'cashback' || (pay === 'card' && !forced && chance(rng, L.cashback)) ? pick(rng, [2000, 5000, 5000, 10000]) : 0

  let event: CustomerEvent | null = null
  if (forced === 'wo') event = 'wo'
  else if (forced === 'forgot') event = 'forgot'
  else if (!forced && chance(rng, L.events * 0.3)) event = 'forgot'

  return {
    id,
    persona: { ...base, greeting: pick(rng, GREETINGS) },
    items,
    wantsTuete: chance(rng, L.tuete),
    payback: chance(rng, L.payback) ? pick(rng, ['card', 'app'] as const) : null,
    pay,
    cardDeclined: forced === 'declined' || (pay === 'card' && !forced && chance(rng, L.declined)),
    cashback,
    pfandbon: forced === 'pfandbon' || (!forced && chance(rng, L.pfandbon)) ? capPfandbon(rand(rng, 1, 24) * 25, items) : 0,
    stornoUid,
    event,
    askItem: event === 'wo' ? pick(rng, ASK_ITEMS) : null,
    birth,
    wantsBon: chance(rng, 0.35),
    shortCoins: forced === 'shortCoins' || (!forced && level === 3 && chance(rng, 0.2)),
  }
}

/** Pfandbon не больше покупки (иначе пришлось бы выплачивать разницу). */
function capPfandbon(cents: number, items: BasketItem[]): number {
  const itemsTotal = items.reduce((a, i) => a + linePrice(i), 0)
  const max = Math.floor((itemsTotal - 100) / 25) * 25
  return Math.max(0, Math.min(cents, max))
}

/** Цена позиции (центы): весовой товар — по весу, плюс залог. */
export function linePrice(item: BasketItem): number {
  const p = item.product
  const base = p.perKg ? Math.round((p.price * (item.weightG ?? 1000)) / 1000) : p.price
  return (base + (p.pfand ?? 0)) * item.qty
}
