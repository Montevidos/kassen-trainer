import { PRODUCTS, ASK_ITEMS, type Product } from '../data/products'
import { chance, pick, rand, type Rng } from './money'

export interface BasketItem {
  uid: string
  product: Product
  qty: number // одинаковые штуки, лежащие вместе (6 × вода)
  weightG?: number // для весовых товаров
}

export type CustomerEvent = 'wo' | 'faster' | 'forgot' | 'tuete'

export interface Persona {
  name: string
  emoji: string
  pitch: number
  voiceIndex: number
  greeting: string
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
  { name: 'Frau Becker', emoji: '👵', pitch: 1.2, voiceIndex: 0 },
  { name: 'Herr Schmidt', emoji: '👨‍🦳', pitch: 0.8, voiceIndex: 1 },
  { name: 'Frau Yılmaz', emoji: '👩', pitch: 1.1, voiceIndex: 0 },
  { name: 'Herr Weber', emoji: '🧔', pitch: 0.85, voiceIndex: 1 },
  { name: 'Frau Nowak', emoji: '👩‍🦰', pitch: 1.05, voiceIndex: 2 },
  { name: 'Herr Fischer', emoji: '👨‍💼', pitch: 0.9, voiceIndex: 3 },
  { name: 'Frau Schulz', emoji: '👩‍🍼', pitch: 1.15, voiceIndex: 2 },
  { name: 'Herr Klein', emoji: '👷', pitch: 0.75, voiceIndex: 1 },
]
const YOUNG: Omit<Persona, 'greeting'>[] = [
  { name: 'Jonas Becker', emoji: '🧑', pitch: 1.0, voiceIndex: 3 },
  { name: 'Lea Wagner', emoji: '👧', pitch: 1.3, voiceIndex: 0 },
  { name: 'Finn Hoffmann', emoji: '👦', pitch: 1.1, voiceIndex: 1 },
]
const GREETINGS = ['Hallo!', 'Guten Tag!', 'Moin!', 'Hallo, guten Tag.', 'Hi!']

const LEVEL = {
  1: { items: [2, 5], plu: 0, pfand: 0.2, multi: 0.1, age: 0, card: 0.25, payback: 0.3, events: 0, storno: 0, pfandbon: 0, declined: 0, cashback: 0, tuete: 0.2 },
  2: { items: [3, 9], plu: 0.5, pfand: 0.4, multi: 0.3, age: 0.2, card: 0.4, payback: 0.45, events: 0.25, storno: 0.1, pfandbon: 0.15, declined: 0.05, cashback: 0.1, tuete: 0.3 },
  3: { items: [5, 14], plu: 0.7, pfand: 0.5, multi: 0.4, age: 0.35, card: 0.45, payback: 0.5, events: 0.5, storno: 0.25, pfandbon: 0.25, declined: 0.15, cashback: 0.25, tuete: 0.35 },
} as const

let uidCounter = 0
const uid = () => `i${++uidCounter}`

export type ForcedScenario = 'shortCoins' | 'age' | 'ageMinor' | 'storno' | 'pfandbon' | 'cashback' | 'declined' | 'bigNote' | 'coins' | 'wo' | 'forgot' | 'plu'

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
  if (forced === 'bigNote' || forced === 'coins' || forced === 'shortCoins') pay = 'cash'
  const cashback = forced === 'cashback' || (pay === 'card' && !forced && chance(rng, L.cashback)) ? pick(rng, [2000, 5000, 5000, 10000]) : 0

  let event: CustomerEvent | null = null
  if (forced === 'wo') event = 'wo'
  else if (forced === 'forgot') event = 'forgot'
  else if (!forced && chance(rng, L.events)) event = pick(rng, ['wo', 'wo', 'faster', 'forgot'] as const)

  return {
    id,
    persona: { ...base, greeting: pick(rng, GREETINGS) },
    items,
    wantsTuete: chance(rng, L.tuete),
    payback: chance(rng, L.payback) ? pick(rng, ['card', 'app'] as const) : null,
    pay,
    cardDeclined: forced === 'declined' || (pay === 'card' && !forced && chance(rng, L.declined)),
    cashback,
    pfandbon: forced === 'pfandbon' || (!forced && chance(rng, L.pfandbon)) ? rand(rng, 1, 24) * 25 : 0,
    stornoUid,
    event,
    askItem: event === 'wo' ? pick(rng, ASK_ITEMS) : null,
    birth,
    wantsBon: chance(rng, 0.35),
    shortCoins: forced === 'shortCoins' || (!forced && level === 3 && chance(rng, 0.2)),
  }
}

/** Цена позиции (центы): весовой товар — по весу, плюс залог. */
export function linePrice(item: BasketItem): number {
  const p = item.product
  const base = p.perKg ? Math.round((p.price * (item.weightG ?? 1000)) / 1000) : p.price
  return (base + (p.pfand ?? 0)) * item.qty
}
