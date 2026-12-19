import type { Locale } from "@/lib/locale";
import { childhood, childhoodTitle } from "./childhood";
import type { KidsProgram } from "./programs";

// Presentation only. The title sent to the application service is always program.title.
const labels = {
  "Занятия по еврейской традиции и изучению Торы": [
    [
      "Jewish tradition and Torah study",
      "Exploring festivals and traditions through stories and interactive activities.",
      "Stories, songs, dancing and workshops introduce children to their roots in a playful, accessible way.",
    ],
    [
      "מסורת יהודית ולימוד תורה",
      "היכרות עם חגים ומסורות באמצעות סיפורים ופעילויות חווייתיות.",
      "סיפורים מרתקים, שירים, ריקודים וסדנאות יוצרים חיבור לשורשים בדרך שמחה, עכשווית ונגישה לילדים.",
    ],
  ],
  "Творческие мастерские": [
    [
      "Creative workshops",
      "Painting, modelling, creativity and fine motor skills.",
      "Clay, watercolours, pastels and natural materials help children discover their creativity, express emotions safely and explore new ways of thinking.",
    ],
    [
      "סדנאות יצירה",
      "ציור, פיסול, פיתוח היצירתיות והמוטוריקה העדינה.",
      "עבודה בחימר, בצבעי מים, בפסטל ובחומרים טבעיים מאפשרת לילדים לגלות את כישרונותיהם, לבטא רגשות בבטחה ולפתח חשיבה יצירתית.",
    ],
  ],
  "Программы для детей с нейроотличиями": [
    [
      "Programs for neurodivergent children",
      "Additional activities adapted with care to each child’s abilities.",
      "Activities take each child’s perception into account. Sensory integration and gentle approaches help children understand physical boundaries, reduce anxiety and feel safe.",
    ],
    [
      "תוכניות לילדים עם שונות נוירולוגית",
      "פעילויות נוספות המותאמות ברגישות ליכולות של כל ילד וילדה.",
      "הפעילויות מתחשבות באופן שבו כל ילד חווה את העולם. שילוב חושי וגישות עדינות עוזרים לחוש את גבולות הגוף, להפחית חרדה ולהרגיש בטוחים.",
    ],
  ],
  "Совместные праздники и встречи": [
    [
      "Family celebrations and gatherings",
      "Warm community events for the whole family.",
      "Children and parents celebrate important occasions together and enjoy time with other families in a warm community atmosphere.",
    ],
    [
      "חגים ומפגשים משותפים",
      "אירועים באווירה קהילתית חמה לכל המשפחה.",
      "מפגשים שבהם ילדים והורים יכולים לציין יחד תאריכים משמעותיים, להרגיש חלק מהקהילה ולבלות באווירה משפחתית וחמה.",
    ],
  ],
  "Коммуникативные навыки и лидерство": [
    [
      "Communication and leadership",
      "Building confidence, emotional intelligence and respect for others.",
      "Children practise listening and expressing their emotions constructively in a group. These skills encourage leadership, confidence and lasting friendships.",
    ],
    [
      "תקשורת ומנהיגות",
      "טיפוח הביטחון העצמי, האינטליגנציה הרגשית והכבוד לזולת.",
      "הילדים מתרגלים הקשבה, התנהלות בקבוצה וביטוי רגשות בדרך מכבדת. המפגשים מפתחים מנהיגות וביטחון עצמי ומניחים יסודות לחברות אמיצה.",
    ],
  ],
  "Разговорный клуб иврита": [
    [
      "Hebrew conversation club",
      "Learning Hebrew through conversation, games and creativity.",
      "A natural introduction to Hebrew through songs, games and conversation. Children gain confidence speaking without rote learning.",
    ],
    [
      "מועדון שיחה בעברית",
      "לימוד עברית דרך שיחה, משחק ויצירה.",
      "היכרות טבעית עם השפה דרך שירים, משחקים ושיחות. הילדים צוברים ביטחון בדיבור ומתגברים על מחסום השפה ללא שינון.",
    ],
  ],
  "Разговорный клуб русского языка": [
    [
      "Russian conversation club",
      "Building vocabulary and speaking Russian with confidence.",
      "For children who want to keep and develop their Russian. Stories, fairy tales and word games help them express their thoughts clearly.",
    ],
    [
      "מועדון שיחה ברוסית",
      "פיתוח יכולת ההבעה והעשרת אוצר המילים ברוסית.",
      "לילדים שרוצים לשמר ולפתח את השפה הרוסית. קוראים סיפורים, משוחחים על אגדות ומשחקים במשחקי מילים כדי ללמוד להביע מחשבות בבהירות.",
    ],
  ],
  "Подростковые клубы «Я и мой путь»": [
    [
      "Teen clubs “My path and me”",
      "Separate gatherings for boys with the Rabbi and for girls with the Rebbetzin, twice a month.",
      "A safe place to talk about life, personal goals and values. The proposed format is two meetings a month, for boys with the Rabbi and for girls with the Rebbetzin.",
    ],
    [
      "מועדוני נוער ״אני והדרך שלי״",
      "מפגשים נפרדים לבנים עם הרב ולבנות עם הרבנית, פעמיים בחודש.",
      "מרחב בטוח לשיחה על שאלות בחיים, הדרך האישית וערכים. המתכונת המוצעת היא שני מפגשים בחודש, לבנים עם הרב ולבנות עם הרבנית.",
    ],
  ],
} as const;

export function programCopy(
  program: Pick<KidsProgram, "title" | "age" | "desc" | "fullDesc">,
  lang: Locale,
) {
  if (program.title === childhoodTitle) {
    const c = childhood(lang);
    return { title: c.title, age: c.age, desc: c.intro, fullDesc: c.about };
  }
  if (lang === "ru") return program;
  const translation = Object.hasOwn(labels, program.title)
    ? labels[program.title as keyof typeof labels]
    : undefined;
  if (!translation) return program;
  const [title, desc, fullDesc] = translation[lang === "en" ? 0 : 1];
  const ages = program.age.match(/\d+-\d+/)?.[0].replace("-", "–");
  const age =
    lang === "en"
      ? ages
        ? "Ages " + ages
        : "All ages"
      : ages
        ? "גילאי \u2066" + ages + "\u2069"
        : "כל הגילאים";
  return { title, age, desc, fullDesc };
}
