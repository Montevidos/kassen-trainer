export type Category = 'obst' | 'backwaren' | 'kuehl' | 'fleisch' | 'trocken' | 'suess' | 'getraenke' | 'alkohol' | 'tabak' | 'drogerie' | 'tk' | 'sonst'

export interface Product {
  id: string
  emoji: string
  de: string
  ru: string
  price: number // центы; для весового товара — за кг
  cat: Category
  pfand?: number // залог за бутылку, центы
  age?: 16 | 18
  plu?: number // код для ручного ввода (весовой/штучный без штрихкода)
  perKg?: boolean // весовой товар
  aisle?: number // ряд в магазине (для вопросов «Wo finde ich …?»)
}

// Цены — ориентировочные цены немецкого дискаунтера; PLU-коды условные (в реальном магазине будут свои).
export const PRODUCTS: Product[] = [
  // Obst & Gemüse
  { id: 'bananen', emoji: '🍌', de: 'Bananen', ru: 'Бананы', price: 169, cat: 'obst', plu: 11, perKg: true, aisle: 1 },
  { id: 'tomaten', emoji: '🍅', de: 'Tomaten lose', ru: 'Помидоры на развес', price: 299, cat: 'obst', plu: 12, perKg: true, aisle: 1 },
  { id: 'zwiebeln', emoji: '🧅', de: 'Zwiebeln lose', ru: 'Лук на развес', price: 149, cat: 'obst', plu: 13, perKg: true, aisle: 1 },
  { id: 'gurke', emoji: '🥒', de: 'Salatgurke', ru: 'Огурец (штука)', price: 69, cat: 'obst', plu: 21, aisle: 1 },
  { id: 'avocado', emoji: '🥑', de: 'Avocado', ru: 'Авокадо (штука)', price: 99, cat: 'obst', plu: 22, aisle: 1 },
  { id: 'zitrone', emoji: '🍋', de: 'Zitrone', ru: 'Лимон (штука)', price: 35, cat: 'obst', plu: 23, aisle: 1 },
  { id: 'aepfel', emoji: '🍎', de: 'Äpfel 1 kg', ru: 'Яблоки 1 кг (пакет)', price: 249, cat: 'obst', aisle: 1 },
  { id: 'kartoffeln', emoji: '🥔', de: 'Kartoffeln 2,5 kg', ru: 'Картофель 2,5 кг', price: 349, cat: 'obst', aisle: 1 },
  { id: 'paprika', emoji: '🫑', de: 'Paprika 3er', ru: 'Перец 3 шт.', price: 199, cat: 'obst', aisle: 1 },
  { id: 'trauben', emoji: '🍇', de: 'Weintrauben 500 g', ru: 'Виноград 500 г', price: 229, cat: 'obst', aisle: 1 },
  { id: 'moehren', emoji: '🥕', de: 'Möhren 1 kg', ru: 'Морковь 1 кг', price: 99, cat: 'obst', aisle: 1 },
  // Backwaren (Backstation — без штрихкода)
  { id: 'broetchen', emoji: '🥖', de: 'Brötchen', ru: 'Булочка', price: 25, cat: 'backwaren', plu: 31, aisle: 2 },
  { id: 'brezel', emoji: '🥨', de: 'Laugenbrezel', ru: 'Брецель', price: 59, cat: 'backwaren', plu: 32, aisle: 2 },
  { id: 'croissant', emoji: '🥐', de: 'Croissant', ru: 'Круассан', price: 49, cat: 'backwaren', plu: 33, aisle: 2 },
  { id: 'brot', emoji: '🍞', de: 'Vollkornbrot', ru: 'Цельнозерновой хлеб', price: 179, cat: 'backwaren', aisle: 2 },
  { id: 'toast', emoji: '🍞', de: 'Toastbrot', ru: 'Тостовый хлеб', price: 119, cat: 'backwaren', aisle: 2 },
  // Kühlregal
  { id: 'milch', emoji: '🥛', de: 'Frische Vollmilch 1 l', ru: 'Молоко 1 л', price: 109, cat: 'kuehl', aisle: 5 },
  { id: 'butter', emoji: '🧈', de: 'Deutsche Markenbutter', ru: 'Сливочное масло', price: 229, cat: 'kuehl', aisle: 5 },
  { id: 'eier', emoji: '🥚', de: 'Eier 10 Stück', ru: 'Яйца 10 шт.', price: 279, cat: 'kuehl', aisle: 5 },
  { id: 'joghurt', emoji: '🍶', de: 'Joghurt 500 g', ru: 'Йогурт 500 г', price: 89, cat: 'kuehl', aisle: 5 },
  { id: 'gouda', emoji: '🧀', de: 'Gouda in Scheiben', ru: 'Гауда ломтиками', price: 199, cat: 'kuehl', aisle: 5 },
  { id: 'mozzarella', emoji: '🧀', de: 'Mozzarella', ru: 'Моцарелла', price: 79, cat: 'kuehl', aisle: 5 },
  { id: 'quark', emoji: '🥣', de: 'Speisequark', ru: 'Творог', price: 69, cat: 'kuehl', aisle: 5 },
  { id: 'sahne', emoji: '🥛', de: 'Schlagsahne', ru: 'Сливки', price: 99, cat: 'kuehl', aisle: 5 },
  { id: 'salami', emoji: '🍕', de: 'Salami Aufschnitt', ru: 'Салями нарезка', price: 159, cat: 'fleisch', aisle: 6 },
  { id: 'haehnchen', emoji: '🍗', de: 'Hähnchenbrustfilet', ru: 'Куриное филе', price: 549, cat: 'fleisch', aisle: 6 },
  { id: 'hack', emoji: '🥩', de: 'Hackfleisch gemischt 500 g', ru: 'Фарш смешанный 500 г', price: 399, cat: 'fleisch', aisle: 6 },
  { id: 'wurst', emoji: '🌭', de: 'Wiener Würstchen', ru: 'Сосиски', price: 249, cat: 'fleisch', aisle: 6 },
  // Trocken
  { id: 'nudeln', emoji: '🍝', de: 'Spaghetti 500 g', ru: 'Спагетти 500 г', price: 99, cat: 'trocken', aisle: 3 },
  { id: 'reis', emoji: '🍚', de: 'Langkornreis 1 kg', ru: 'Рис 1 кг', price: 149, cat: 'trocken', aisle: 3 },
  { id: 'mehl', emoji: '🌾', de: 'Weizenmehl 1 kg', ru: 'Мука 1 кг', price: 89, cat: 'trocken', aisle: 3 },
  { id: 'zucker', emoji: '🧂', de: 'Zucker 1 kg', ru: 'Сахар 1 кг', price: 119, cat: 'trocken', aisle: 3 },
  { id: 'kaffee', emoji: '☕', de: 'Röstkaffee 500 g', ru: 'Кофе молотый 500 г', price: 599, cat: 'trocken', aisle: 3 },
  { id: 'tee', emoji: '🍵', de: 'Früchtetee', ru: 'Фруктовый чай', price: 129, cat: 'trocken', aisle: 3 },
  { id: 'muesli', emoji: '🥣', de: 'Müsli', ru: 'Мюсли', price: 219, cat: 'trocken', aisle: 3 },
  { id: 'tomatensosse', emoji: '🥫', de: 'Passierte Tomaten', ru: 'Томатное пюре', price: 59, cat: 'trocken', aisle: 3 },
  { id: 'oel', emoji: '🫒', de: 'Sonnenblumenöl 1 l', ru: 'Подсолнечное масло 1 л', price: 199, cat: 'trocken', aisle: 3 },
  // Süßes
  { id: 'schoko', emoji: '🍫', de: 'Vollmilchschokolade', ru: 'Молочный шоколад', price: 119, cat: 'suess', aisle: 4 },
  { id: 'gummi', emoji: '🍬', de: 'Fruchtgummi', ru: 'Мармелад', price: 99, cat: 'suess', aisle: 4 },
  { id: 'chips', emoji: '🥔', de: 'Kartoffelchips', ru: 'Чипсы', price: 149, cat: 'suess', aisle: 4 },
  { id: 'kekse', emoji: '🍪', de: 'Butterkekse', ru: 'Печенье', price: 89, cat: 'suess', aisle: 4 },
  // TK
  { id: 'pizza', emoji: '🍕', de: 'TK-Pizza Salami', ru: 'Замороженная пицца', price: 249, cat: 'tk', aisle: 7 },
  { id: 'pommes', emoji: '🍟', de: 'TK-Pommes 1 kg', ru: 'Картофель фри замор.', price: 229, cat: 'tk', aisle: 7 },
  { id: 'eis', emoji: '🍨', de: 'Eiscreme Vanille', ru: 'Мороженое ваниль', price: 199, cat: 'tk', aisle: 7 },
  // Getränke (Einweg-Pfand 0,25 €, Mehrweg 0,08/0,15 €)
  { id: 'wasser', emoji: '💧', de: 'Mineralwasser 1,5 l', ru: 'Минеральная вода 1,5 л', price: 25, cat: 'getraenke', pfand: 25, aisle: 8 },
  { id: 'cola', emoji: '🥤', de: 'Cola 1,5 l', ru: 'Кола 1,5 л', price: 129, cat: 'getraenke', pfand: 25, aisle: 8 },
  { id: 'saft', emoji: '🧃', de: 'Orangensaft 1 l', ru: 'Апельсиновый сок 1 л', price: 149, cat: 'getraenke', aisle: 8 },
  { id: 'energy', emoji: '⚡', de: 'Energy Drink 0,25 l', ru: 'Энергетик (банка)', price: 69, cat: 'getraenke', pfand: 25, aisle: 8 },
  // Alkohol / Tabak — проверка возраста
  { id: 'bier', emoji: '🍺', de: 'Pils 0,5 l', ru: 'Пиво 0,5 л', price: 79, cat: 'alkohol', pfand: 8, age: 16, aisle: 9 },
  { id: 'bierdose', emoji: '🍺', de: 'Bier Dose 0,5 l', ru: 'Пиво банка 0,5 л', price: 69, cat: 'alkohol', pfand: 25, age: 16, aisle: 9 },
  { id: 'wein', emoji: '🍷', de: 'Rotwein trocken', ru: 'Красное вино', price: 349, cat: 'alkohol', age: 16, aisle: 9 },
  { id: 'sekt', emoji: '🍾', de: 'Sekt', ru: 'Игристое вино', price: 399, cat: 'alkohol', age: 16, aisle: 9 },
  { id: 'wodka', emoji: '🍸', de: 'Wodka 0,7 l', ru: 'Водка 0,7 л', price: 899, cat: 'alkohol', age: 18, aisle: 9 },
  { id: 'zigaretten', emoji: '🚬', de: 'Zigaretten', ru: 'Сигареты', price: 900, cat: 'tabak', age: 18, aisle: 0 },
  // Drogerie
  { id: 'klopapier', emoji: '🧻', de: 'Toilettenpapier 8 Rollen', ru: 'Туалетная бумага 8 рул.', price: 399, cat: 'drogerie', aisle: 10 },
  { id: 'spuelmittel', emoji: '🧴', de: 'Spülmittel', ru: 'Средство для посуды', price: 95, cat: 'drogerie', aisle: 10 },
  { id: 'zahnpasta', emoji: '🪥', de: 'Zahnpasta', ru: 'Зубная паста', price: 79, cat: 'drogerie', aisle: 10 },
  { id: 'shampoo', emoji: '🧴', de: 'Shampoo', ru: 'Шампунь', price: 125, cat: 'drogerie', aisle: 10 },
  { id: 'windeln', emoji: '👶', de: 'Windeln', ru: 'Подгузники', price: 599, cat: 'drogerie', aisle: 10 },
]

export const TUETE: Product = { id: 'tuete', emoji: '🛍️', de: 'Tragetasche', ru: 'Пакет', price: 25, cat: 'sonst' }

export const byId = (id: string) => PRODUCTS.find((p) => p.id === id) ?? (id === TUETE.id ? TUETE : undefined)

/** Товары без штрихкода — вводятся кодом PLU (шпаргалка у кассы). */
export const PLU_LIST = PRODUCTS.filter((p) => p.plu).sort((a, b) => a.plu! - b.plu!)

/** Вопросы «Wo finde ich …?» — что может спросить покупатель. */
export const ASK_ITEMS: { de: string; ru: string; aisle: number | null; voice: string }[] = [
  { de: 'Mehl', ru: 'муку', aisle: 3 , voice: 'wo_mehl' },
  { de: 'Milch', ru: 'молоко', aisle: 5 , voice: 'wo_milch' },
  { de: 'Toilettenpapier', ru: 'туалетную бумагу', aisle: 10 , voice: 'wo_klopapier' },
  { de: 'Batterien', ru: 'батарейки', aisle: 0 , voice: 'wo_batterien' },
  { de: 'Backpapier', ru: 'пергамент для выпечки', aisle: 3 , voice: 'wo_backpapier' },
  { de: 'frische Blumen', ru: 'свежие цветы', aisle: null , voice: 'wo_blumen' },
  { de: 'Hefe', ru: 'дрожжи', aisle: 5 , voice: 'wo_hefe' },
]

export const AISLE_NAMES: Record<number, string> = {
  0: 'hier an der Kasse',
  1: 'Gang eins, bei Obst und Gemüse',
  2: 'Gang zwei, an der Backstation',
  3: 'Gang drei',
  4: 'Gang vier, bei den Süßigkeiten',
  5: 'Gang fünf, im Kühlregal',
  6: 'Gang sechs, bei Fleisch und Wurst',
  7: 'Gang sieben, bei der Tiefkühlware',
  8: 'Gang acht, bei den Getränken',
  9: 'Gang neun',
  10: 'Gang zehn, bei der Drogerie',
}
