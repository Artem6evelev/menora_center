import { translate, type Locale } from "@/lib/locale";
export const childhoodTitle = "Еврейское детство";
export function childhood(lang: Locale) {
  const t = translate(lang);
  return {
    title: t(childhoodTitle, "Jewish Childhood", "ילדות יהודית"),
    age: t("5–12 лет", "Ages 5–12", "גילאי \u20665–12\u2069"),
    subtitle: t(
      "Еженедельное занятие для детей 5–12 лет.",
      "A weekly session for children aged 5–12.",
      "מפגש שבועי לילדים בגילאי \u20665–12\u2069.",
    ),
    schedule: t(
      "По понедельникам вечером.",
      "On Monday evenings.",
      "בימי שני בערב.",
    ),
    intro: t(
      "Еженедельное занятие «Еврейское детство» для детей 5–12 лет.",
      "A weekly Jewish Childhood session for children aged 5–12.",
      "מפגש שבועי של ״ילדות יהודית״ לילדים בגילאי \u20665–12\u2069.",
    ),
    program: t(
      "Каждая встреча включает в себя:",
      "Each meeting includes",
      "בכל מפגש",
    ),
    cards: [
      t(
        "Разбор недельной главы в игровом формате.",
        "Exploring the weekly Torah portion through play.",
        "לימוד פרשת השבוע דרך משחק.",
      ),
      t(
        "Игры на коммуникацию и развитие лидерства.",
        "Games that build communication and leadership skills.",
        "משחקים לפיתוח תקשורת ומנהיגות.",
      ),
      t("Творческую мастерскую.", "A creative workshop.", "סדנת יצירה."),
      t("Театральное искусство.", "Theatre arts.", "אומנות התיאטרון."),
      t(
        "И, конечно, тёплую дружелюбную атмосферу.",
        "And, of course, a warm, friendly atmosphere.",
        "וכמובן, אווירה חמה וחברותית.",
      ),
    ],
    inclusive: t(
      "В Menorah Kids мы создаём инклюзивную и открытую среду для всех детей.",
      "At Menorah Kids we create an inclusive and welcoming environment for all children.",
      "במנורה קידס אנו יוצרים סביבה מכילה ופתוחה לכל הילדים.",
    ),
    about: t(
      "Наши встречи — это место, где еврейские традиции, игра, творчество и развитие соединяются в живом и понятном для детей формате.",
      "Our meetings bring Jewish traditions, play, creativity and development together in a lively way children can understand.",
      "במפגשים שלנו מסורת יהודית, משחק, יצירה והתפתחות משתלבים בדרך חיה וברורה לילדים.",
    ),
    when: t("Когда", "When", "מתי"),
    time: t("понедельник, вечер.", "Monday evening.", "יום שני בערב."),
    cost: t("Стоимость", "Cost", "עלות"),
    price: t(
      "Занятия без оплаты для членов общины Бейт Хабад Менора, Ришон-ле-Цион.",
      "Free of charge for members of the Beit Chabad Menorah community in Rishon LeZion.",
      "ללא תשלום לחברי קהילת בית חב״ד מנורה, ראשון לציון.",
    ),
    limited: t(
      "Количество мест ограничено.",
      "Places are limited.",
      "מספר המקומות מוגבל.",
    ),
    cta: t(
      "Записаться / оставить заявку",
      "Register / apply",
      "להרשמה או להגשת בקשה",
    ),
  };
}
