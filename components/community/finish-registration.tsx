"use client";

import { useEffect, useRef, useState } from "react";
import { completeRegistrationDraft } from "@/actions/community-drafts";

export default function FinishRegistration({ draftId }: { draftId: string }) {
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void completeRegistrationDraft(draftId).then(result => {
      if (!result.success) {
        setError(result.message);
        return;
      }
      window.location.replace("/dashboard");
    }).catch(() => setError("Не удалось подтвердить сохранение анкеты. Проверьте данные."));
  }, [draftId]);

  return <main className="mx-auto max-w-xl px-5 py-32 text-center">
    {error ? <div role="alert">{error} <a className="underline" href={"/register?draft=" + encodeURIComponent(draftId)}>Вернуться к анкете</a></div>
      : <p role="status">Сохраняем анкету…</p>}
  </main>;
}
