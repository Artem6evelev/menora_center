"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { translate, type Locale } from "@/lib/locale";
import { createPortal } from "react-dom";
import { mountCover, type CoverDraft } from "./editor.mjs";
import "./editor.css";

type Props = {
  title: string;
  lang: Locale;
  author?: string;
  topic?: string;
  disabled?: boolean;
  value?: File | null;
  onApply: (file: File) => Promise<void>;
};

// Key this component by the lesson ID. Never mount a nested form inside the editor.
export default function LessonCoverButton(props: Props) {
  const t = translate(props.lang);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const applied = useRef<{ file: File; draft: CoverDraft } | null>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
    if (applied.current && props.value !== applied.current.file) applied.current = null;
  }, [props]);

  useLayoutEffect(() => {
    const target = trigger.current;
    const modal = dialog.current;
    const root = host.current;
    if (!open || !modal || !root) return;
    const { title, author, topic, lang, value } = latest.current;
    const editor = mountCover(root, {
      title, author, topic, logo: "/logos/menorah-cover-mark.png",
      lang, initial: applied.current?.draft,
      initialPhoto: value || undefined,
      onApply: async (file, draft) => {
        if (latest.current.disabled) throw new Error("Форма занята");
        await latest.current.onApply(file);
        applied.current = { file, draft };
      },
      onClose: () => setOpen(false),
    });
    const cancel = (event: Event) => {
      event.preventDefault();
      if (!editor.isBusy()) setOpen(false);
    };
    modal.addEventListener("cancel", cancel);
    modal.showModal();
    return () => {
      modal.removeEventListener("cancel", cancel);
      editor.destroy();
      modal.close();
      target?.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <>
      <button type="button" className="mc-cover-trigger" ref={trigger}
        aria-haspopup="dialog" disabled={props.disabled} onClick={() => setOpen(true)}>
        {props.value
          ? t("Изменить обложку", "Edit cover", "עריכת תמונה")
          : t("Создать обложку", "Create cover", "יצירת תמונה")}
      </button>
      {open && createPortal(
        <dialog className="mc-cover-modal" ref={dialog} lang={props.lang}
          dir={props.lang === "he" ? "rtl" : "ltr"}
          aria-label={t("Обложка урока", "Lesson cover", "תמונת השיעור")}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key !== "Tab") return;
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
              "button:enabled,input:enabled,textarea:enabled,[tabindex='0']",
            )).filter(node => node.getClientRects().length && !node.closest("[inert]"));
            const first = controls[0], last = controls.at(-1);
            if (first && last && document.activeElement === (event.shiftKey ? first : last)) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }}
          onClick={(event) => event.stopPropagation()}>
          <div ref={host} />
        </dialog>,
        document.body,
      )}
    </>
  );
}
