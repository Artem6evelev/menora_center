"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Calendar, X } from "lucide-react";
import { childhood, childhoodTitle } from "@/lib/kids/childhood";
import { rememberProgram } from "@/lib/kids/program-selection";
import type { kidsProgramCards } from "@/lib/kids/program-cards";
import KidsWhatsApp from "./KidsWhatsApp";
import { ease } from "./KidsMotion";

export type ProgramCard = (typeof kidsProgramCards)[number];

export default function KidsProgramDialog({
  program,
  close,
}: {
  program: ProgramCard;
  close: () => void;
}) {
  const { isSignedIn, isLoaded, userId } = useAuth();
  const c = childhood("ru"),
    weekly = program.title === childhoodTitle;
  const [form, setForm] = useState(weekly);
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const duration = reduce ? 0 : 0.24;
  const early = "Предварительная заявка";
  useEffect(() => {
    const el = dialog.current!;
    const trigger = document.activeElement;
    const root = document.documentElement;
    const { overflow, scrollbarGutter } = root.style;
    root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      root.style.overflow = overflow;
      root.style.scrollbarGutter = scrollbarGutter;
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  const go = (value: boolean) => {
    setForm(value);
    content.current?.scrollTo({ top: 0, behavior: "instant" });
    content.current?.focus({ preventScroll: true });
  };
  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="modal-title"
      className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none bg-transparent text-inherit p-0 backdrop:bg-transparent overflow-hidden"
    >
      <div className="flex items-center justify-center h-full p-3 sm:p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration }}
          onClick={close}
          className="absolute inset-0 bg-neutral-900/40 dark:bg-black/60 backdrop-blur-md cursor-pointer"
          aria-hidden
        />
        <motion.div
          initial={{ opacity: 0, scale: reduce ? 1 : 0.96, y: reduce ? 0 : 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: reduce ? 1 : 0.98, y: reduce ? 0 : 8 }}
          transition={{ duration, ease }}
          className="bg-white dark:bg-neutral-900 w-full max-w-3xl rounded-[32px] sm:rounded-[40px] shadow-2xl relative z-10 overflow-hidden border border-neutral-200 dark:border-neutral-800 flex flex-col max-h-[92dvh]"
        >
          <header
            className={
              "p-4 sm:p-8 sm:pb-6 flex items-start gap-3 sm:gap-6 border-b border-neutral-100 dark:border-neutral-800 " +
              program.bg
            }
          >
            <div
              className={
                "w-10 h-10 sm:w-16 sm:h-16 rounded-[16px] sm:rounded-[20px] bg-white dark:bg-neutral-950 flex items-center justify-center shadow-sm shrink-0 " +
                program.color
              }
              aria-hidden
            >
              <program.icon size={28} />
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <span className="inline-block px-3 py-1 mb-2 rounded-full bg-white/50 dark:bg-black/20 text-[10px] font-black uppercase tracking-widest text-neutral-600 dark:text-neutral-300">
                {program.age}
              </span>
              <h3
                id="modal-title"
                className="text-lg sm:text-3xl font-black text-neutral-900 dark:text-white tracking-tighter leading-tight [overflow-wrap:anywhere]"
              >
                {program.title}
              </h3>
            </div>
            <button
              type="button"
              aria-label="Закрыть окно программы"
              onClick={close}
              className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center transition-colors text-neutral-500 shrink-0 motion-safe:hover:rotate-90 duration-300"
            >
              <X size={20} aria-hidden />
            </button>
          </header>
          <div
            ref={content}
            tabIndex={-1}
            className="p-5 sm:p-8 overflow-y-auto overscroll-contain min-h-0 outline-none custom-scrollbar"
            aria-live="polite"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.section
                key={String(form)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration / 2 }}
                className="space-y-5"
              >
                <h4 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white">
                  {weekly ? "Запись на детскую программу" : early}
                </h4>
                {weekly ? (
                  <p>
                    {c.schedule} {c.price} {c.limited}
                  </p>
                ) : (
                  <p className="font-medium">
                    Сейчас занятия по этому направлению не проводятся. Можно
                    оставить предварительную заявку.
                  </p>
                )}
                {form ? (
                  <>
                    <p className="text-neutral-600 dark:text-neutral-300">
                      Дети добавляются и записываются с профиля еврейской мамы.
                      Если ребёнка может записать только отец, обратитесь к
                      администратору.
                    </p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      В кабинете проверьте список детей в разделе «Моя семья».
                      Заявка отправляется после подтверждения в карточке
                      программы.
                    </p>
                    {isLoaded ? (
                      <a
                        href={
                          isSignedIn
                            ? "/dashboard/kids"
                            : "/register?returnTo=%2Fdashboard%2Fkids"
                        }
                        onClick={() => rememberProgram(program.title, "ru", userId)}
                        className="block rounded-2xl bg-[#FFB800] p-4 text-center font-bold text-black hover:bg-amber-400"
                      >
                        {isSignedIn
                          ? "Продолжить в кабинете"
                          : "Пройти регистрационную анкету"}
                      </a>
                    ) : (
                      <p role="status">Загрузка…</p>
                    )}
                    {weekly && <KidsWhatsApp className="w-full" />}
                  </>
                ) : (
                  <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed sm:text-lg">
                    {program.fullDesc}
                  </p>
                )}
              </motion.section>
            </AnimatePresence>
          </div>
          <footer className="p-3 sm:p-6 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 flex gap-3 shrink-0">
            <button
              onClick={() => (form && !weekly ? go(false) : close())}
              className="flex-1 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors"
            >
              {form && !weekly ? "Назад" : "Закрыть"}
            </button>
            {!form && (
              <button
                onClick={() => go(true)}
                className={
                  "flex-[2] py-4 px-2 rounded-2xl font-black uppercase tracking-widest text-[10px] text-white shadow-xl flex items-center justify-center gap-2 transition-transform active:scale-95 " +
                  program.glowBg
                }
              >
                <Calendar size={16} aria-hidden />
                Оставить заявку
              </button>
            )}
          </footer>
        </motion.div>
      </div>
    </dialog>
  );
}
