// Фиксированные реплики покупателей — озвучиваются заранее (Chatterbox) каждым из 4 голосов.
// Суммы покупатель вслух не называет: они видны на столе и мониторе.

export interface VoiceLine { de: string; ru: string }

export const CUSTOMER_VOICE: Record<string, VoiceLine> = {
  hallo: { de: 'Hallo!', ru: 'Здравствуйте!' },
  guten_tag: { de: 'Guten Tag!', ru: 'Добрый день!' },
  moin: { de: 'Moin!', ru: 'Привет! (северное приветствие)' },
  hallo_gt: { de: 'Hallo, guten Tag.', ru: 'Здравствуйте, добрый день.' },
  morgen: { de: 'Guten Morgen!', ru: 'Доброе утро!' },

  payback_card: { de: 'Ja, hier ist meine Karte.', ru: 'Да, вот моя карта.' },
  payback_app: { de: 'Ja, ich hab sie in der App.', ru: 'Да, она у меня в приложении.' },
  payback_no: { de: 'Nein, hab ich nicht.', ru: 'Нет, у меня нет.' },

  intro_all: { de: 'So, das ist alles.', ru: 'Так, это всё.' },
  intro_tuete: { de: 'Und eine Tüte, bitte.', ru: 'И пакет, пожалуйста.' },
  intro_pfand: { de: 'Hier ist noch mein Pfandbon.', ru: 'Вот ещё мой чек за бутылки.' },
  intro_pfand_tuete: { de: 'Hier ist noch mein Pfandbon. Und eine Tüte, bitte.', ru: 'Вот ещё мой чек за бутылки. И пакет, пожалуйста.' },
  was_macht: { de: 'Was macht das?', ru: 'Сколько с меня?' },

  wo_mehl: { de: 'Sagen Sie mal, wo finde ich Mehl?', ru: 'Скажите, где найти муку?' },
  wo_milch: { de: 'Sagen Sie mal, wo finde ich Milch?', ru: 'Скажите, где найти молоко?' },
  wo_klopapier: { de: 'Sagen Sie mal, wo finde ich Toilettenpapier?', ru: 'Скажите, где найти туалетную бумагу?' },
  wo_batterien: { de: 'Sagen Sie mal, wo finde ich Batterien?', ru: 'Скажите, где найти батарейки?' },
  wo_backpapier: { de: 'Sagen Sie mal, wo finde ich Backpapier?', ru: 'Скажите, где найти пергамент для выпечки?' },
  wo_blumen: { de: 'Sagen Sie mal, haben Sie frische Blumen?', ru: 'Скажите, у вас есть свежие цветы?' },
  wo_hefe: { de: 'Sagen Sie mal, wo finde ich Hefe?', ru: 'Скажите, где найти дрожжи?' },
  wo_danke: { de: 'Ah, danke!', ru: 'А, спасибо!' },

  faster: { de: 'Geht’s vielleicht ein bisschen schneller? Ich hab’s eilig.', ru: 'Можно побыстрее? Я тороплюсь.' },
  na_gut: { de: 'Na gut.', ru: 'Ну ладно.' },
  storno: { de: 'Ach, das hier nehme ich doch nicht. Tut mir leid!', ru: 'Ой, вот это я всё-таки не возьму. Извините!' },

  age_show: { de: 'Ja, klar, hier.', ru: 'Да, конечно, вот.' },
  age_refused: { de: 'Was? Echt jetzt? Na gut, dann eben ohne.', ru: 'Что? Серьёзно? Ну ладно, тогда без этого.' },

  forgot: { de: 'Oh nein! Ich hab mein Portemonnaie vergessen!', ru: 'О нет! Я забыл(а) кошелёк!' },
  forgot_phone: { de: 'Ach, warten Sie, ich kann ja mit dem Handy zahlen!', ru: 'А, подождите, я же могу заплатить телефоном!' },

  pay_card: { de: 'Mit Karte, bitte.', ru: 'Картой, пожалуйста.' },
  pay_bar: { de: 'Bar, bitte. Hier.', ru: 'Наличными. Вот.' },
  pay_phone: { de: 'Ich zahle mit dem Handy.', ru: 'Я заплачу телефоном.' },
  so_bitte: { de: 'So, bitte.', ru: 'Вот, пожалуйста.' },
  cashback_20: { de: 'Mit Karte. Und kann ich noch zwanzig Euro abheben?', ru: 'Картой. И можно ещё снять двадцать евро?' },
  cashback_50: { de: 'Mit Karte. Und kann ich noch fünfzig Euro abheben?', ru: 'Картой. И можно ещё снять пятьдесят евро?' },
  cashback_100: { de: 'Mit Karte. Und kann ich noch hundert Euro abheben?', ru: 'Картой. И можно ещё снять сто евро?' },
  cashback_give: { de: 'Und dann das Bargeld, bitte.', ru: 'И теперь наличные, пожалуйста.' },
  declined_what: { de: 'Oh… Was ist passiert?', ru: 'Ой… что случилось?' },
  declined_cash: { de: 'Komisch… Dann zahle ich eben bar.', ru: 'Странно… Тогда заплачу наличными.' },

  cash_exact: { de: 'Moment, ich hab’s passend.', ru: 'Минутку, у меня без сдачи.' },
  cash_round: { de: 'Bar. Moment, ich hab noch Kleingeld dazu.', ru: 'Наличными. Минутку, у меня ещё мелочь.' },
  cash_fiver: { de: 'Bar. Dann bekomme ich einen Fünfer zurück.', ru: 'Наличными. Тогда мне сдачи будет пятёрка.' },
  cash_big_50: { de: 'Bar. Ich hab leider nur einen Fünfziger.', ru: 'Наличными. У меня, к сожалению, только пятьдесят.' },
  cash_big_100: { de: 'Bar. Ich hab leider nur einen Hunderter.', ru: 'Наличными. У меня, к сожалению, только сотня.' },
  cash_big_200: { de: 'Bar. Ich hab leider nur einen Zweihunderter.', ru: 'Наличными. У меня, к сожалению, только двести.' },
  late_coins: { de: 'Ach, warten Sie, ich hab noch ein paar Cent!', ru: 'Ой, подождите, у меня есть ещё пара центов!' },
  ask_coins_ok: { de: 'Ja, Moment… hier, bitte.', ru: 'Да, минутку… вот, пожалуйста.' },

  // каверзные ситуации с деньгами
  too_little_rest: { de: 'Oh, Entschuldigung! Hier ist der Rest.', ru: 'Ой, извините! Вот остальное.' },
  claims_exact: { de: 'Bar. Das passt genau, oder?', ru: 'Наличными. Тут ровно, да?' },
  coin_pile: { de: 'Bar. Ich zahle mit Kleingeld, ich hab so viele Münzen.', ru: 'Наличными. Заплачу мелочью, у меня столько монет.' },
  wants_coins: { de: 'Bar. Und das Rückgeld bitte nur in Münzen, ich brauche Kleingeld.', ru: 'Наличными. И сдачу, пожалуйста, только монетами — мне нужна мелочь.' },
  split_5: { de: 'Ich zahle fünf Euro bar und den Rest mit Karte.', ru: 'Я заплачу пять евро наличными, а остальное картой.' },
  split_10: { de: 'Ich zahle zehn Euro bar und den Rest mit Karte.', ru: 'Я заплачу десять евро наличными, а остальное картой.' },
  split_20: { de: 'Ich zahle zwanzig Euro bar und den Rest mit Karte.', ru: 'Я заплачу двадцать евро наличными, а остальное картой.' },
  complaint: { de: 'Moment mal, Sie haben mir zu wenig rausgegeben!', ru: 'Минуточку, вы мне недодали сдачи!' },
  complaint_sorry: { de: 'Ach so, stimmt. Entschuldigung!', ru: 'А, точно. Извините!' },
  complaint_thanks: { de: 'Danke, jetzt stimmt es.', ru: 'Спасибо, теперь правильно.' },
  exchange: { de: 'Hallo! Können Sie mir einen Fünfziger wechseln?', ru: 'Здравствуйте! Можете разменять пятьдесят евро?' },
  danke: { de: 'Danke!', ru: 'Спасибо!' },
  danke_schoen: { de: 'Danke schön!', ru: 'Большое спасибо!' },
  gerne: { de: 'Gerne.', ru: 'Пожалуйста.' },
  bon_yes: { de: 'Ja, gerne.', ru: 'Да, пожалуйста.' },
  bon_no: { de: 'Nein danke, brauche ich nicht.', ru: 'Нет, спасибо, не нужно.' },
  bye: { de: 'Danke, Ihnen auch! Tschüss!', ru: 'Спасибо, и вам! Пока!' },
}

/** Реплики коллеги (старшей смены) — один голос. */
export const COLLEAGUE_VOICE: Record<string, VoiceLine> = {
  storno_done: { de: 'So, Storno ist drin.', ru: 'Так, сторно сделано.' },
}

export const VOICES = ['F1', 'M1', 'F2', 'M2'] as const
export type VoiceId = (typeof VOICES)[number]
export const CASHIER_REF_VOICE: VoiceId = 'F1'
export const COLLEAGUE_VOICE_ID: VoiceId = 'F2'

export const customerClipId = (line: string, voice: VoiceId) => `c-${voice}-${line}`
export const cashierClipId = (phraseId: string) => `k-${phraseId}`
export const numberClipId = (cents: number) => `n-${cents}`
