export default function QuestionnaireIntro({
  resume = false,
  onStart,
}: {
  resume?: boolean;
  onStart?: () => void;
}) {
  const label = resume ? "Продолжить заполнение" : "Заполнить анкету";
  const button =
    "inline-flex w-full sm:w-auto items-center justify-center rounded-2xl bg-[#FFB800] px-6 py-4 text-center font-bold text-black shadow-sm transition-colors hover:bg-amber-400 focus-visible:outline-2";
  return (
    <section
      lang="ru"
      dir="ltr"
      aria-labelledby="questionnaire-title"
      className="mb-7 space-y-4"
    >
      <h1
        id="questionnaire-title"
        className="text-3xl font-black tracking-tight"
      >
        Давайте познакомимся ближе!
      </h1>
      <p>
        Мы хотим, чтобы участие в жизни Menorah Center было интересным и
        полезным для вас и вашей семьи.
      </p>
      <p>
        Пожалуйста, заполните небольшую анкету. Ваши ответы помогут нам
        подобрать подходящие мероприятия, образовательные программы и встречи с
        учётом ваших интересов и особенностей вашей семьи.
      </p>
      {onStart ? (
        <button type="button" className={button} onClick={onStart}>
          {label}
        </button>
      ) : (
        <a className={button} href="#questionnaire">
          {label}
        </a>
      )}
      <p className="text-sm text-neutral-600 dark:text-neutral-300">
        Ваши данные используются для организации вашего участия в программах
        общины.
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm underline underline-offset-4">
        <a href="/privacy" target="_blank" rel="noopener noreferrer">
          Политика конфиденциальности
        </a>
        <a href="/contact" target="_blank" rel="noopener noreferrer">
          Помощь и контакты
        </a>
      </div>
    </section>
  );
}
