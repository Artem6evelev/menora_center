import Link from "next/link";
import { EmptyState, Library } from "@/components/lessons/library";
import s from "@/components/lessons/library.module.css";

export default function LessonNotFound() {
  return (
    <Library lang="ru">
      <EmptyState>
        <h1>Урок недоступен</h1>
        <Link href="/lessons" className={s.primary}>Все уроки</Link>
      </EmptyState>
    </Library>
  );
}
