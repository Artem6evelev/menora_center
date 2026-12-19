"use client";

import { communityContact } from "@/lib/telegram/contact";

export default function RegistrationStopped({ onChange, pending, error }: {
  onChange: () => void;
  pending: boolean;
  error?: string;
}) {
  return (
    <section data-registration-stopped lang="ru" dir="ltr" className="space-y-5" aria-labelledby="registration-stop-title">
      <div className="space-y-4" role="status">
        <h1 id="registration-stop-title" className="text-3xl font-black tracking-tight">Спасибо за ваш интерес к Menorah Center!</h1>
        <p>Сейчас регистрация в личном кабинете доступна участникам, соответствующим условиям общины.</p>
        <p>Будем рады видеть вас на открытых мероприятиях.</p>
      </div>
      <div className="flex flex-col gap-3 text-center font-bold">
        <a className="rounded-2xl bg-[#FFB800] px-6 py-4 text-black shadow-sm transition-colors hover:bg-amber-400" href="/">На главную</a>
        <a className="rounded-2xl border px-4 py-3" href="/events?open=1">Открытые мероприятия</a>
        <a className="rounded-2xl border px-4 py-3" href={communityContact.url} target="_blank" rel="noopener noreferrer">Связаться с администратором</a>
        <button type="button" disabled={pending} onClick={onChange} className="underline underline-offset-4 py-3 disabled:opacity-60">Изменить ответ</button>
      </div>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </section>
  );
}
