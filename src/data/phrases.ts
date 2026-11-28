// Фразы кассира: что нужно сказать (de), что это значит (ru), какие варианты принимаем при проверке.

export interface CashierPhrase {
  id: string
  task: string // задание по-русски: что нужно сделать
  de: string // эталонная фраза
  ru: string // перевод
  variants: string[] // допустимые варианты (сравнение нечёткое)
  tip?: string // подсказка по произношению/употреблению
  /** Если true — фраза должна содержать сумму (проверяется отдельно). */
  needsAmount?: boolean
  /** Сумма в винительном падеже («einen Cent»). */
  accusative?: boolean
}

export const CASHIER: Record<string, CashierPhrase> = {
  greet: {
    id: 'greet', task: 'Поздоровайся с покупателем', de: 'Hallo, guten Tag!', ru: 'Здравствуйте!',
    variants: ['Hallo', 'Guten Tag', 'Hallo guten Tag', 'Guten Morgen', 'Moin', 'Moin moin', 'Guten Abend', 'Grüß Gott', 'Servus', 'Hi'],
    tip: 'Утром — «Guten Morgen», после ~18:00 — «Guten Abend». На севере говорят «Moin».',
  },
  payback: {
    id: 'payback', task: 'Спроси про карту Payback', de: 'Haben Sie eine Payback-Karte?', ru: 'У вас есть карта Payback?',
    variants: ['Haben Sie eine Payback Karte', 'Haben Sie Payback', 'Sammeln Sie Payback Punkte', 'Payback Karte', 'Haben Sie die Payback Karte', 'Payback'],
    tip: 'С 2025 года в Netto работает Payback (раньше была DeutschlandCard). Читается «пэйбэк».',
  },
  total: {
    id: 'total', task: 'Назови сумму покупки', de: 'Das macht {amount}, bitte.', ru: 'С вас {amountRu}.',
    variants: ['Das macht', 'Das macht bitte', 'Das wären', 'Macht zusammen'], needsAmount: true,
    tip: 'Немецкие числа «наоборот»: 47 = sieben-und-vierzig (семь-и-сорок). Слово «Euro» можно не говорить второй раз: «zwölf Euro fünfzig».',
  },
  barOderKarte: {
    id: 'barOderKarte', task: 'Спроси, как покупатель будет платить', de: 'Bar oder mit Karte?', ru: 'Наличными или картой?',
    variants: ['Bar oder mit Karte', 'Bar oder Karte', 'Zahlen Sie bar oder mit Karte', 'Möchten Sie bar oder mit Karte zahlen', 'Mit Karte oder bar'],
  },
  karteBitte: {
    id: 'karteBitte', task: 'Попроси приложить или вставить карту', de: 'Bitte die Karte vorhalten oder einstecken.', ru: 'Приложите или вставьте карту, пожалуйста.',
    variants: ['Bitte die Karte vorhalten', 'Bitte Karte einstecken', 'Sie können jetzt mit Karte zahlen', 'Bitte schön Sie können zahlen', 'Bitte Karte vorhalten oder einstecken', 'Sie können jetzt zahlen', 'Karte bitte'],
  },
  abgelehnt: {
    id: 'abgelehnt', task: 'Карта не прошла — скажи об этом и предложи другой способ', de: 'Die Karte wurde leider abgelehnt. Haben Sie eine andere Karte oder Bargeld?', ru: 'К сожалению, карту отклонили. У вас есть другая карта или наличные?',
    variants: ['Die Karte wurde leider abgelehnt', 'Leider abgelehnt haben Sie eine andere Karte', 'Haben Sie eine andere Karte oder Bargeld', 'Die Zahlung hat nicht geklappt', 'Leider hat es nicht funktioniert'],
  },
  ausweis: {
    id: 'ausweis', task: 'Попроси показать удостоверение личности', de: 'Darf ich bitte Ihren Ausweis sehen?', ru: 'Можно посмотреть ваше удостоверение?',
    variants: ['Darf ich bitte Ihren Ausweis sehen', 'Darf ich Ihren Ausweis sehen', 'Kann ich Ihren Ausweis sehen', 'Haben Sie einen Ausweis dabei', 'Ihren Ausweis bitte', 'Ausweis bitte'],
    tip: 'Пиво и вино — с 16 лет, крепкий алкоголь и сигареты — с 18. Если сомневаешься, что покупателю есть 25 — спрашивай.',
  },
  verweigern: {
    id: 'verweigern', task: 'Покупатель слишком молод — вежливо откажи', de: 'Tut mir leid, das darf ich Ihnen leider nicht verkaufen.', ru: 'Извините, это я вам продать не могу.',
    variants: ['Tut mir leid das darf ich Ihnen nicht verkaufen', 'Das darf ich Ihnen leider nicht verkaufen', 'Tut mir leid das geht leider nicht', 'Leider darf ich das nicht verkaufen'],
  },
  storno: {
    id: 'storno', task: 'Покупатель передумал — позови коллегу для сторно', de: 'Einen Moment bitte, ich rufe kurz eine Kollegin für den Storno.', ru: 'Минутку, я позову коллегу, чтобы отменить позицию.',
    variants: ['Einen Moment bitte ich rufe kurz eine Kollegin', 'Ich brauche einen Storno', 'Kann mal jemand zum Storno kommen', 'Storno bitte', 'Ich rufe kurz einen Kollegen', 'Kein Problem einen Moment'],
    tip: 'Сторно (отмена позиции) кассир обычно не может сделать сам — нужен ключ/код старшего.',
  },
  rueckgeld: {
    id: 'rueckgeld', task: 'Отдай сдачу и назови её', de: '{amount} zurück, bitte schön.', ru: '{amountRu} сдачи, пожалуйста.',
    variants: ['zurück bitte schön', 'Ihr Rückgeld', 'und zurück', 'bitte schön', 'zurück'], needsAmount: true,
    tip: 'Можно назвать, что получила, и сдачу: «Von zwanzig Euro — sieben fünfzig zurück».',
  },
  passt: {
    id: 'passt', task: 'Покупатель дал без сдачи — поблагодари', de: 'Passt genau, vielen Dank!', ru: 'Ровно, спасибо!',
    variants: ['Passt genau danke', 'Passt genau vielen Dank', 'Passt danke schön', 'Genau passend danke', 'Danke schön passt', 'Vielen Dank'],
  },
  bon: {
    id: 'bon', task: 'Предложи чек', de: 'Möchten Sie den Bon?', ru: 'Вам нужен чек?',
    variants: ['Möchten Sie den Bon', 'Möchten Sie den Kassenbon', 'Brauchen Sie den Bon', 'Den Bon dazu', 'Bon dazu', 'Möchten Sie die Quittung', 'Brauchen Sie den Kassenbon'],
    tip: 'В Германии действует Bonpflicht: чек обязательно нужно предложить.',
  },
  bye: {
    id: 'bye', task: 'Попрощайся', de: 'Schönen Tag noch, tschüss!', ru: 'Хорошего дня, до свидания!',
    variants: ['Schönen Tag noch', 'Schönen Tag noch tschüss', 'Tschüss', 'Auf Wiedersehen', 'Schönen Abend noch', 'Schönes Wochenende', 'Danke tschüss', 'Einen schönen Tag', 'Wiedersehen'],
  },
  wo: {
    id: 'wo', task: 'Ответь, где найти товар', de: 'Das finden Sie in {aisle}.', ru: 'Это в ряду …',
    variants: ['Das finden Sie in Gang', 'Gang', 'Das ist in Gang', 'Da hinten', 'Im Regal', 'Das haben wir leider nicht', 'Leider nicht', 'Das führen wir leider nicht'],
  },
  moment: {
    id: 'moment', task: 'Покупатель торопит — вежливо попроси подождать', de: 'Einen Moment bitte, ich beeile mich.', ru: 'Минутку, пожалуйста, я стараюсь быстрее.',
    variants: ['Einen Moment bitte', 'Ich beeile mich', 'Sofort', 'Gleich', 'Entschuldigung einen Moment', 'Moment bitte'],
  },
  vergessen: {
    id: 'vergessen', task: 'Покупатель забыл кошелёк — успокой его', de: 'Kein Problem, ich lege die Sachen kurz zur Seite.', ru: 'Ничего страшного, я отложу покупки.',
    variants: ['Kein Problem ich lege die Sachen zur Seite', 'Kein Problem', 'Ich lege es zur Seite', 'Ich stelle es zurück', 'Das ist kein Problem'],
  },
  abheben: {
    id: 'abheben', task: 'Покупатель хочет снять наличные — подтверди', de: 'Ja, gerne. Das geht mit Karte.', ru: 'Да, конечно. Это делается с картой.',
    variants: ['Ja gerne', 'Ja klar', 'Gerne', 'Ja das geht', 'Kein Problem', 'Ja natürlich'],
    tip: 'Снять наличные на кассе можно только при оплате картой (EC/Girocard).',
  },
  pruefen: {
    id: 'pruefen', task: 'Крупная купюра — скажи, что проверишь её', de: 'Einen Moment, ich prüfe kurz den Schein.', ru: 'Минутку, я проверю купюру.',
    variants: ['Einen Moment ich prüfe kurz den Schein', 'Ich prüfe kurz', 'Ich muss den Schein kurz prüfen', 'Moment bitte'],
  },
  tuete: {
    id: 'tuete', task: 'Спроси, нужен ли пакет', de: 'Brauchen Sie eine Tüte?', ru: 'Вам нужен пакет?',
    variants: ['Brauchen Sie eine Tüte', 'Möchten Sie eine Tüte', 'Eine Tüte dazu', 'Tüte dazu'],
  },
  centsBitte: {
    id: 'centsBitte', task: 'В кассе кончилась мелочь — попроси у покупателя центы', de: 'Haben Sie vielleicht {amount}? Mir fehlt das Kleingeld.', ru: 'У вас не найдётся {amountRu}? У меня не хватает мелочи.',
    variants: ['Haben Sie vielleicht', 'Mir fehlt das Kleingeld', 'Hätten Sie vielleicht'], needsAmount: true, accusative: true,
    tip: 'Попроси столько центов, чтобы сдачу можно было собрать из того, что есть в кассе. Пример: сдача 2,53 €, нет 1 и 2 ct → «Haben Sie vielleicht zwei Cent?» → сдача 2,55 €.',
  },
  kleingeld: {
    id: 'kleingeld', task: 'Спроси, нет ли у покупателя мелочи', de: 'Haben Sie es vielleicht passend?', ru: 'У вас, может быть, есть без сдачи?',
    variants: ['Haben Sie es vielleicht passend', 'Haben Sie es passend', 'Haben Sie Kleingeld', 'Haben Sie vielleicht zwei Cent'],
  },
}

/** Что говорит покупатель — для тренировки понимания на слух. */
export interface CustomerLine {
  de: string
  ru: string
}

export const CUSTOMER_LINES: CustomerLine[] = [
  { de: 'Hallo!', ru: 'Здравствуйте!' },
  { de: 'Ich zahle bar.', ru: 'Я заплачу наличными.' },
  { de: 'Mit Karte, bitte.', ru: 'Картой, пожалуйста.' },
  { de: 'Kann ich kontaktlos zahlen?', ru: 'Можно оплатить бесконтактно?' },
  { de: 'Nein, ich habe keine Payback-Karte.', ru: 'Нет, у меня нет карты Payback.' },
  { de: 'Ja, ich hab sie in der App.', ru: 'Да, она у меня в приложении.' },
  { de: 'Moment, ich hab’s passend.', ru: 'Минутку, у меня есть без сдачи.' },
  { de: 'Warten Sie, ich hab noch zwei Cent.', ru: 'Подождите, у меня есть ещё два цента.' },
  { de: 'Den Bon brauche ich nicht.', ru: 'Чек мне не нужен.' },
  { de: 'Ja, den Bon hätte ich gern.', ru: 'Да, чек я бы взял(а).' },
  { de: 'Und eine Tüte, bitte.', ru: 'И пакет, пожалуйста.' },
  { de: 'Ach, den Joghurt will ich doch nicht.', ru: 'Ой, йогурт я всё-таки не буду.' },
  { de: 'Kann ich noch fünfzig Euro abheben?', ru: 'Можно ещё снять пятьдесят евро?' },
  { de: 'Wo finde ich Mehl?', ru: 'Где найти муку?' },
  { de: 'Geht’s vielleicht ein bisschen schneller?', ru: 'Можно немного побыстрее?' },
  { de: 'Oh nein, ich hab mein Portemonnaie vergessen!', ru: 'О нет, я забыл(а) кошелёк!' },
  { de: 'Können Sie mir einen Fünfziger wechseln?', ru: 'Можете разменять пятьдесят евро?' },
  { de: 'Das Angebot steht aber mit zwanzig Prozent im Prospekt.', ru: 'Но в проспекте эта акция со скидкой двадцать процентов.' },
  { de: 'Haben Sie noch Pfandbons?', ru: 'Вы принимаете чеки за тару?' },
  { de: 'Hier ist mein Pfandbon.', ru: 'Вот мой чек за сданные бутылки.' },
  { de: 'Stimmt so.', ru: 'Сдачи не надо.' },
  { de: 'Danke, Ihnen auch!', ru: 'Спасибо, и вам!' },
  { de: 'Das ist zu viel, ich hatte nur zwei davon.', ru: 'Это слишком много, у меня было только две штуки.' },
  { de: 'Sie haben mir zu wenig rausgegeben.', ru: 'Вы дали мне сдачи меньше, чем нужно.' },
]
