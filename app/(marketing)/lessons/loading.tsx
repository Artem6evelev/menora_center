import { Library } from "@/components/lessons/library";
import s from "@/components/lessons/library.module.css";

export default function LoadingLessons() {
  return (
    <Library lang="ru">
      <div role="status" className={s.skeleton}>
        <span className="sr-only">Загружаем уроки…</span>
        <div />
        <div className={s.grid}>
          {Array.from({ length: 8 }, (_, i) => <div key={i} />)}
        </div>
      </div>
    </Library>
  );
}
