import { FaWhatsapp } from "react-icons/fa";

const message = [
  "Здравствуйте, Наоми! 👋",
  "Хочу узнать подробнее о занятиях",
  "«Еврейское детство» в Menorah Kids.",
].join("\n");
const href = "https://wa.me/972553056740?text=" + encodeURIComponent(message);

export default function KidsWhatsApp({
  className = "",
}: {
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-center justify-center gap-2 text-center text-sm underline underline-offset-4 motion-safe:transition-colors hover:text-green-800 dark:hover:text-green-400 ${className}`}
    >
      <FaWhatsapp
        aria-hidden
        className="size-5 shrink-0 text-green-600 dark:text-green-500 motion-safe:transition-transform motion-safe:group-hover:scale-110"
      />
      Написать в WhatsApp
    </a>
  );
}
