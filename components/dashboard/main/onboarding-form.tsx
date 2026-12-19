"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import ChildEditor, { ChildValue } from "@/components/community/child-editor";
import FilterFields from "@/components/community/filter-fields";
import ProfileFields, { type CommunityFields } from "@/components/community/profile-fields";
import { pauseRegistrationAttempt, saveRegistrationProgress, canResumeRegistrationAttempt } from "@/actions/community-progress";
import { useAttempt } from "@/components/community/attempt-context";
import { eventReturnTo } from "@/lib/community/policy";
import { saveCommunityProfile, saveResourceChoice } from "@/actions/community";
import { prepareRegistrationDraft, completeRegistrationDraft } from "@/actions/community-drafts";
import { Affiliation, communityAccess, Gender, FILTER_VERSION, hasFilterProfile } from "@/lib/community/policy";
import QuestionnaireIntro from "@/components/community/questionnaire-intro";
import { translate,type Locale } from "@/lib/locale";
import { miniAppDictionaries } from "@/lib/telegram/miniapp-i18n";
import GiyurChoice, { type GiyurChoiceValue } from "@/components/community/giyur-choice";
import { affiliationMessage, fullProfileInput } from "@/lib/community/validation";
import RegistrationStopped from "@/components/community/registration-stopped";
import ExistingAccountEntry from "@/components/community/existing-account-entry";

type Child = ChildValue;
type Fields = CommunityFields;
const dateValue = (value: unknown) => { const date = new Date(String(value)); return value && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : ""; };
export default function OnboardingForm({ userId = null, initialProfile = null, initialDraft = null, preferDraft = false, draftId, returnTo = "/dashboard", onSaved, eventTitle, resume = false, lang="ru" }: {
  userId?: string | null; initialProfile?: any; initialDraft?: any; preferDraft?: boolean; draftId?: string;
  returnTo?: string; resume?: boolean; onSaved?: () => void; eventTitle?: string; lang?:Locale;
}) {
  const router = useRouter(); const clerk = useClerk();
  const copy = miniAppDictionaries[lang],t=translate(lang);
  const current = hasFilterProfile(initialProfile);
  // Anonymous and legacy drafts only fill gaps. Newer, server-verified edits
  // by this member also preserve deliberate changes and explicitly empty fields.
  const answers = preferDraft && initialDraft?.affiliation ? initialDraft :
    initialProfile?.affiliation === "none" || current ? initialProfile : initialDraft;
  const ordinary = {
    ...initialDraft,
    ...Object.fromEntries(Object.entries(initialProfile ?? {}).filter(([,value]) =>
      value != null && value !== "" && (!Array.isArray(value) || value.length > 0))),
  };
  if (initialProfile?.city) ordinary.cityId = initialProfile.cityId;
  if (initialProfile?.childrenData?.length) ordinary.childrenData = initialProfile.childrenData;
  if (preferDraft) Object.assign(ordinary, initialDraft);
  const [affiliation, setAffiliation] = useState<Affiliation | "">(answers?.affiliation || "");
  const [filterEditing, setFilterEditing] = useState(!current || !!initialDraft);
  const [gender, setGender] = useState<Gender | "">((preferDraft ? ordinary.gender : initialProfile?.gender || answers?.gender) || "");
  const [giyurStage, setGiyurStage] = useState<GiyurChoiceValue>(
    preferDraft ? initialDraft?.giyurStage || "" :
      (initialProfile?.affiliation === "giyur" && initialProfile.giyurStage) || initialDraft?.giyurStage || ""
  );
  const [cityId, setCityId] = useState<string | null>(ordinary?.cityId || null);
  const [revision, setRevision] = useState(initialProfile?.filterRevision || 0);
  const [fields, setFields] = useState<Fields>({ firstName: ordinary?.firstName || "", lastName: ordinary?.lastName || "",
    phone: ordinary?.phone || "+972", dateOfBirth: dateValue(ordinary?.dateOfBirth), city: ordinary?.city || "",
    maritalStatus: ordinary?.maritalStatus || "", spouseName: ordinary?.spouseName || "", hasChildren: ordinary?.hasChildren ?? false });
  const [children, setChildren] = useState<Child[]>((ordinary?.childrenData || []).map((child: any) => ({
    id: child.id, draftId: child.draftId, gender: child.gender, name: child.name || "", dateOfBirth: child.dateOfBirth || child.birthDate || "",
  })));
  const [childrenChanged, setChildrenChanged] = useState(initialDraft?.childrenData !== undefined);
  const pendingChildren = useRef<Child[] | null>(null);
  const [childrenPending, setChildrenPending] = useState(false);
  useEffect(() => { if (pendingChildren.current && JSON.stringify(pendingChildren.current) === JSON.stringify(children)) pendingChildren.current = null; }, [children]);
  const [agreed, setAgreed] = useState((preferDraft ? ordinary.agreedToPrivacy : initialProfile?.agreedToPrivacy || initialDraft?.agreedToPrivacy) === true);
  const [pending, setPending] = useState(false); const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const stopped = affiliation === "none";
  const departing = useRef(false);
  const attempt = useRef<{ id: string; payload: string } | null>(null);
  const canEditChildren = communityAccess({ affiliation, gender, giyurStage, filterVersion: FILTER_VERSION, filterCompletedAt: new Date(), isProfileComplete: true }).canManageChildren;
  const expanded = affiliation === "maternal" || affiliation === "giyur";
  function payload() {
    const list = pendingChildren.current || children;
    return { ...fields, spouseName: fields.maritalStatus === "married" ? fields.spouseName : null,
      affiliation, gender, cityId,
      ...(affiliation === "giyur" && giyurStage ? { giyurStage } : {}),
      returnTo: eventReturnTo(returnTo), expectedRevision: revision, agreedToPrivacy: agreed,
      ...(canEditChildren && (fields.hasChildren || (childrenChanged && !list.length)) ? { childrenData: list.filter(child => child.name.trim() || child.dateOfBirth) } : {}),
    };
  }
  const { register: registerPrepare, setStopped } = useAttempt();
  useEffect(() => {
    setStopped(stopped);
    return () => setStopped(false);
  }, [stopped, setStopped]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(payload()); latest.current = payload();
  const [hydrated, setHydrated] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftError, setDraftError] = useState("");
  const storageKey = `menora-attempt:${userId || 'guest'}:${eventReturnTo(returnTo)}`;
  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      const stored = sessionStorage.getItem(storageKey);
      if (!draftId && stored && !new URL(window.location.href).searchParams.has('draft') && /^[0-9a-f-]{36}$/.test(stored)) {
        const allowed = await canResumeRegistrationAttempt(stored, eventReturnTo(returnTo));
        if (cancelled) return;
        if (allowed) { window.location.replace(`/register?draft=${stored}&returnTo=${encodeURIComponent(eventReturnTo(returnTo))}`); return; }
        sessionStorage.removeItem(storageKey);
      }
      if (cancelled) return;
      const id = draftId || crypto.randomUUID();
      attempt.current = { id, payload: '' }; sessionStorage.setItem(storageKey, id);
      if (!draftId) { const url = new URL(window.location.href); url.searchParams.set('draft', id); window.history.replaceState(null, '', url.pathname + url.search); }
      setHydrated(true);
    }
    void initialize().catch(() => setError('Не удалось восстановить попытку. Обновите страницу.'));
    return () => { cancelled = true; };
  }, [draftId, storageKey, returnTo, router]);
  const flushProgress = useCallback(async (nextChildren?: Child[]) => {
    const id = attempt.current?.id;
    if (!id) throw new Error('Дождитесь загрузки анкеты');
    if (nextChildren !== undefined) pendingChildren.current = nextChildren;
    const data = { ...latest.current, ...(nextChildren ? { childrenData: nextChildren } : {}) };
    const { returnTo: target, ...progress } = data;
    if (progress.affiliation === "none") throw new Error("Регистрация остановлена");
    const clean = progress;
    setDraftStatus(translate(lang)("Сохраняем черновик…","Saving draft…","שומר טיוטה…")); setDraftError('');
    const request = queue.current.catch(() => {}).then(() => saveRegistrationProgress(clean, id, target));
    queue.current = request;
    let result;
    try { result = await request; }
    catch { if (nextChildren !== undefined) pendingChildren.current = null; setDraftStatus(''); throw new Error('Не удалось сохранить черновик. Повторите сохранение.'); }
    if (!result.success) { if (nextChildren !== undefined) pendingChildren.current = null; setDraftStatus(''); throw new Error(result.message); }
    setDraftStatus(translate(lang)("Черновик сохранён","Draft saved","הטיוטה נשמרה")); setDraftError(''); return id;
  }, [lang]);
  const serializedProgress = JSON.stringify(payload());
  useEffect(() => {
    if (!hydrated || pending || childrenPending || saved || !affiliation || stopped || departing.current) return;
    const timer = setTimeout(() => { void flushProgress().catch(error => setDraftError(error.message)); }, 500);
    return () => clearTimeout(timer);
  }, [serializedProgress, hydrated, pending, childrenPending, saved, affiliation, stopped, flushProgress]);
  useEffect(() => { registerPrepare(saved || stopped ? null : () => flushProgress()); return () => registerPrepare(null); }, [registerPrepare, flushProgress, saved, stopped]);
  const finish = useCallback((result: any) => {
    if (!result.success) { setError(result.message); return; }
    setRevision(result.revision); setSaved(true);
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(`menora-attempt:guest:${eventReturnTo(returnTo)}`);
    onSaved?.();
    if (result.redirectTo && !onSaved) {
      window.location.replace("/dashboard");
      return;
    }
    router.refresh();
  }, [onSaved, router, storageKey, returnTo]);
  function changeAnswer(value: Affiliation | "") {
    setAffiliation(value);
    setFilterEditing(true);
    setError("");
    setSaved(false);
    if (value !== "none") return;
    setStopped(true);
    window.scrollTo({ top: 0, behavior: "instant" });
    const id = attempt.current?.id;
    const existing = userId && initialProfile ? userId : null;
    if (!existing && !affiliation && !draftId) return;
    setPending(true);
    // Wait for already-started autosave before revoking a previously prepared
    // submission. An anonymous answer is never sent to the server.
    void (async () => {
      if (existing) {
        const result = await saveResourceChoice(existing, { affiliation: "none", expectedRevision: revision });
        if (result.stopped) setRevision(result.revision);
        else setError(result.message);
      }
      if (id) {
        await Promise.allSettled([queue.current]);
        await pauseRegistrationAttempt(id);
      }
    })().catch(() => setError("Не удалось обновить анкету. Проверьте соединение и обновите страницу."))
      .finally(() => setPending(false));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setSaved(false);
    if (!affiliation) { setError(affiliationMessage); return; }
    if (stopped || pending) return;
    const checked = fullProfileInput.safeParse(payload());
    if (!checked.success) { setError(copy.errors.invalid_profile); return; }
    if (!cityId && (!initialProfile?.city || initialProfile.cityId || fields.city !== initialProfile.city)) { setError(copy.errors.cityRequired); return; }
    setPending(true);
    let preparedForLogin = false;
    try {
      if (userId) { finish(await (draftId ? completeRegistrationDraft(draftId, checked.data) : saveCommunityProfile(userId, checked.data))); return; }
      const serialized = JSON.stringify(checked.data);
      if (!attempt.current) attempt.current = { id: crypto.randomUUID(), payload: serialized };
      await flushProgress();
      const prepared = await prepareRegistrationDraft(checked.data, attempt.current!.id, eventReturnTo(returnTo));
      if (!prepared.success) { setError(prepared.message); return; }
      preparedForLogin = true;
      if (!clerk.client) throw new Error("Вход ещё загружается");
      const suffix = `registration=1&draft=${encodeURIComponent(prepared.draftId)}`;
      departing.current = true;
      await clerk.client.signIn.authenticateWithRedirect({ strategy: "oauth_google",
        redirectUrl: `/sso-callback?${suffix}`, redirectUrlComplete: `/auth/complete?${suffix}` });
    } catch { departing.current = false; setError(preparedForLogin
      ? "Не удалось завершить вход. Анкета сохранена на сервере на 30 минут. Попробуйте снова."
      : "Не удалось подтвердить сохранение анкеты. Проверьте соединение и попробуйте снова."); }
    finally { setPending(false); }
  }
  return <div lang={lang} dir={lang==="he"?"rtl":"ltr"} className="w-full max-w-3xl mx-auto rounded-[32px] md:rounded-[40px] border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-8 md:p-12 shadow-xl">
    {stopped ? <RegistrationStopped pending={pending} error={error} onChange={() => changeAnswer("")} /> : <>
    {!userId && <div className="mb-6"><ExistingAccountEntry returnTo={returnTo} /></div>}
    {!onSaved && <QuestionnaireIntro resume={resume} />}{eventTitle && <p className="font-semibold mb-3">{eventTitle}</p>}
    <form id="questionnaire" tabIndex={-1} onSubmit={submit}
      onInvalidCapture={event => {
        if ((event.target as HTMLInputElement).name === "affiliation") setError(affiliationMessage);
      }} className="space-y-6 scroll-mt-28">
      {(!current || filterEditing) && <FilterFields copy={copy.filter} affiliation={affiliation} gender={gender} disabled={pending || childrenPending || !hydrated}
        onAffiliation={changeAnswer}
        onGender={value => { setGender(value); setSaved(false); }} />}
      {!affiliation && <button className="w-full rounded-2xl bg-[#FFB800] py-4 font-bold text-black" type="submit" disabled={!hydrated || pending}>Продолжить</button>}
      {current && !filterEditing && <button type="button" className="underline" onClick={() => setFilterEditing(true)}>{copy.changeFilter}</button>}
      {expanded && <fieldset disabled={pending || childrenPending || !hydrated} className="space-y-6 min-w-0">
        {affiliation === "giyur" && <GiyurChoice value={giyurStage} onChange={setGiyurStage} />}
        <ProfileFields copy={copy.fields} cityCopy={copy.city} fields={fields} onChange={setFields} cityId={cityId}
          onCityChange={(city, id) => { setFields(previous => ({ ...previous, city })); setCityId(id); }} />
        {canEditChildren && fields.hasChildren && <ChildEditor copy={copy.children} items={children} disabled={pending || childrenPending} onSave={async next => { setChildrenPending(true); try { await flushProgress(next); setChildren(next); setChildrenChanged(true); if (!next.length) setFields(previous => ({ ...previous, hasChildren: false })); } finally { setChildrenPending(false); } }} />}
        <label className="flex gap-3 items-start"><input type="checkbox" required checked={agreed} onChange={event => setAgreed(event.target.checked)} className="mt-1 accent-[#FFB800]" /><span>{copy.privacy} <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">{copy.privacyLink}</a>.</span></label>
        <div id="clerk-captcha" />
        <button type="submit" className="w-full py-4 rounded-2xl bg-[#FFB800] text-black font-black disabled:opacity-60" disabled={pending || !affiliation || !gender || saved}>{pending ? copy.saving : userId ? copy.saveEdit : t("Продолжить с Google","Continue with Google","המשך עם Google")}</button>
      </fieldset>}
      {draftStatus && <p role="status" className="text-sm text-neutral-500">{draftStatus}</p>}
      {draftError && <p role="alert" className="text-red-600 text-sm">{draftError}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 text-red-700 p-4">{error}</p>}
    </form>
    </>}
  </div>;
}
