"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  LogOut,
  UserRound,
  ArrowRight,
  HeartHandshake,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import GiyurChoice, { type GiyurChoiceValue } from "@/components/community/giyur-choice";
import { affiliationMessage } from "@/lib/community/policy";
import QuestionnaireIntro from "@/components/community/questionnaire-intro";
import { MiniAppHeader, WelcomeCard, ProfileStatusCard, ActionCard, BottomNav, EventSkeleton } from "./ui";
import { EventListSection } from "./event-list-section";
import { EventEntry, EventLaunchPreview } from "./event-entry";
import { useMiniAppFocus } from "./use-miniapp-focus";
import type { MiniAppLaunch } from "@/lib/telegram/event-launch";
import { miniAppUiCopy } from "@/lib/telegram/miniapp-ui-copy";
import { Ticket } from "lucide-react";
import FilterFields from "@/components/community/filter-fields";
import RegistrationStopped from "@/components/community/registration-stopped";
import { communityAccess, FILTER_VERSION } from "@/lib/community/policy";
import type { Affiliation, Gender } from "@/lib/community/policy";
import type { MiniAppProfileData } from "@/lib/telegram/miniapp-profile";
import {
  miniAppDictionaries,
  type MiniAppLanguage,
  type MiniAppCopy,
} from "@/lib/telegram/miniapp-i18n";
import {
  connectMiniAppBridge,
  loadTelegramWebApp,
  miniAppRequest,
  MiniAppRequestError,
  type MiniAppBridge,
} from "@/lib/telegram/miniapp-client";
import dynamic from "next/dynamic";
import { createMiniAppCache } from "@/lib/telegram/miniapp-cache";
import { markMiniApp } from "@/lib/telegram/miniapp-performance";
import type { MiniAppEvent } from "./event-card";
import type { MiniAppKidsData } from "@/lib/telegram/miniapp-kids";
const MiniAppEvents = dynamic(() => import("./events"));
const MiniAppKids = dynamic(() => import("./kids"), { loading: () => <EventSkeleton label="Загружаем Menorah Kids…" /> });
const MiniAppProfileForm = dynamic(() => import("./profile-form"), { loading: () => <EventSkeleton label="Загружаем профиль…" /> });
import { eventCopy } from "@/lib/telegram/event-copy";
import { MiniAppContact } from "./contact";
import { MenorahKidsEntry } from "./kids-entry";
import type { ChildValue } from "@/components/community/child-editor";
import { requestMessage } from "./request-message";
import {
  clearQuestionnaireDraft, openQuestionnaireDraft, type DraftAnswers, type DraftFields,
} from "@/lib/telegram/miniapp-draft";

type ProfileResponse = MiniAppProfileData & { ok: true };

// Presentation only. First registration still posts the signed launch, required
// answers and entire profile together, for independent server-side validation.
function continueQuestionnaire(data: ProfileResponse, answers: DraftAnswers): ProfileResponse {
  const profile = { ...data.profile, ...answers,
    giyurStage: answers.affiliation === "giyur" ? answers.giyurStage : null };
  const access = communityAccess({ ...profile, filterVersion: FILTER_VERSION,
    filterCompletedAt: new Date(), isProfileComplete: true });
  return { ...data, profile, permissions: { ...data.permissions, canEditChildren: access.canManageChildren },
    summary: { ...data.summary, questionnaireStatus: "partial", nextStep: "profile",
      affiliation: answers.affiliation, filterCompleted: true } };
}

export function MiniAppSplash({
  copy = miniAppDictionaries.ru,
}: {
  copy?: MiniAppCopy;
}) {
  return (
    <div className="miniapp-splash" role="status">
      <Logo linked={false} appearance="light" />
      <p>{copy.loading}</p>
      <EventSkeleton label={copy.loading} />
    </div>
  );
}

function FilterForm({
  data,
  copy,
  onSave, onStop,
}: {
  data: MiniAppProfileData;
  copy: MiniAppCopy;
  onSave: (input: unknown) => Promise<void>; onStop: () => void;
}) {
  // A current, explicitly recorded answer needs only its missing clarification.
  const [clarifying, setClarifying] = useState(data.permissions.needsGiyurStage);
  const [stage, setStage] = useState<GiyurChoiceValue>(
    data.summary.filterCompleted ? (data.profile.giyurStage ?? "") : "",
  );
  const [affiliation, setAffiliation] = useState<Affiliation | "">(
    (data.summary.filterCompleted && data.profile.affiliation !== "none") || clarifying ? (data.profile.affiliation ?? "") : "",
  );
  const [gender, setGender] = useState<Gender | "">(
    data.profile.gender ?? "",
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!affiliation) { setError(affiliationMessage); return; }
    if (affiliation === "none") { onStop(); return; }
    setPending(true);
    setError("");
    try {
      await onSave({
        affiliation,
        ...(affiliation === "giyur" ? {giyurStage: stage} : {}),
        gender,
      });
    } catch (failure) {
      setError(requestMessage(failure, copy));
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-6" data-miniapp-form="filter"
      onInvalidCapture={event => {
        if ((event.target as HTMLInputElement).name === "affiliation") setError(affiliationMessage);
      }}>
      {clarifying ? (
        <button type="button" className="miniapp-text-action" disabled={pending}
          onClick={() => setClarifying(false)}>{copy.changeFilter}</button>
      ) : <FilterFields
        affiliation={affiliation}
        gender={gender}
        copy={copy.filter}
        disabled={pending}
        onAffiliation={(value) => {
          if (value === "none") { onStop(); return; }
          setAffiliation(value);
          setError("");
        }}
        onGender={setGender}
      />}
      {affiliation === "giyur" && <GiyurChoice value={stage} onChange={setStage} />}
      {error && (
        <p role="alert" className="miniapp-error">
          {error}
        </p>
      )}
      <div className="miniapp-form-actions"><button
        type="submit"
        className="miniapp-primary w-full"
        disabled={pending}
      >
        {pending ? copy.saving : copy.next}
        <ArrowRight size={18} aria-hidden="true" className="rtl:rotate-180" />
      </button></div>
    </form>
  );
}

export default function MiniApp({ preview = false }: { preview?: boolean }) {
  const root = useRef<HTMLDivElement>(null),
    bridge = useRef<MiniAppBridge | null>(null),
    tag = useRef<string>();
  const nestedBack = useRef<(() => void) | null>(null);
  useMiniAppFocus(root);
  const onNested = useCallback((handler: (() => void) | null) => {
    nestedBack.current = handler;
  }, []);
  const [launchEvent, setLaunchEvent] = useState<MiniAppLaunch["event"]>(null);
  const [entryGate, setEntryGate] = useState(false), [onboardingStarted, setOnboardingStarted] = useState(false);
  const [stopNow, setStopNow] = useState(false), [entryApproved, setEntryApproved] = useState(false);
  const [onlyOpenEvents, setOnlyOpenEvents] = useState(false);
  const [initialEvent, setInitialEvent] = useState<string>();
  // Navigation hint only: profile completion and Kids permissions still apply.
  const intendedSection = useRef<"kids"|"events"|"registrations" | null>(null);
  const bootSequence = useRef(0);
  const launchSignal = useRef<AbortSignal>();
  const draft = useRef<Awaited<ReturnType<typeof openQuestionnaireDraft>>>();
  const localAnswers = useRef<DraftAnswers>();
  const localFields = useRef<DraftFields>();
  const [draftFailed, setDraftFailed] = useState(false);
  const discardDraft = useCallback(() => {
    localAnswers.current = undefined;
    localFields.current = undefined;
    if (draft.current) draft.current.clear();
    else clearQuestionnaireDraft();
  }, []);
  const saveFields = useCallback((fields?: DraftFields) => {
    localFields.current = fields;
    const store = draft.current;
    void store?.save({ answers: localAnswers.current, fields }).catch(() => {
      if (draft.current === store) setDraftFailed(true);
    });
  }, []);
  const mutations = useRef(new Set<AbortController>());
  const cancelMutations = useCallback(() => {
    for (const controller of mutations.current) controller.abort();
    mutations.current.clear();
  }, []);
  const activeSequence = bootSequence.current;
  const [instanceCache] = useState(() => createMiniAppCache());

  const [status, setStatus] = useState<
      "loading" | "ready" | "outside" | "error" | "logout"
    >("loading");
  const [data, setData] = useState<MiniAppProfileData | null>(null),
    [view, setView] = useState<
      "profile" | "filter" | "events" | "registrations" | "kids" | null
    >(null);
  const [retry, setRetry] = useState(0),
    [bridgeVersion, setBridgeVersion] = useState(0),
    [dirty, setDirty] = useState(false);
  const [actionError, setActionError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const language: MiniAppLanguage = "ru";
  const copy = miniAppDictionaries[language], nextStep = data?.summary.nextStep;
  const stopped = stopNow || (nextStep === "resources" && view !== "filter");
  const mandatory = nextStep !== "home";
  const showPublicEvent = !!launchEvent && !entryApproved && !onboardingStarted && mandatory
    && nextStep !== "resources";
  const screen = stopped ? "resources" : showPublicEvent ? "entry"
    : mandatory ? (view === "filter" || nextStep === "resources" ? "filter" : nextStep)
    : view ?? "home";
  const uiCopy = miniAppUiCopy[language];
  const accept = useCallback(
    (result: { data: ProfileResponse; tag?: string }) => {
      tag.current = result.tag;
      setData(result.data);
    },
    [],
  );
  const updateProfile = useCallback((snapshot: ProfileResponse) => {
    if (activeSequence !== bootSequence.current) return false;
    accept({ data: snapshot, tag: snapshot.profileVersion });
    instanceCache.invalidate("events", "registrations", "kids");
    return true;
  }, [accept, instanceCache, activeSequence]);
  const kidsSnapshot = useCallback((snapshot: MiniAppKidsData) => {
    if (activeSequence !== bootSequence.current) return;
    tag.current = snapshot.profileVersion;
    setData({ ...snapshot.profileSnapshot, profile: { ...snapshot.profileSnapshot.profile, childrenData: snapshot.children } });
  }, [activeSequence]);
  useEffect(() => {
    const previousLang = document.documentElement.lang,
      previousDir = document.documentElement.dir;
    document.documentElement.lang = language;
    document.documentElement.dir = "ltr";
    return () => {
      document.documentElement.lang = previousLang;
      document.documentElement.dir = previousDir;
    };
  }, [language]);
  useEffect(() => {
    const controller = new AbortController(),
      sequence = ++bootSequence.current;
    launchSignal.current = controller.signal;
    const timer = setTimeout(() => {
      void (async () => {
        instanceCache.clear();
        cancelMutations(); tag.current = undefined;
        setBusy(false); setDirty(false); setSaved(false);
        draft.current = undefined; localAnswers.current = undefined; localFields.current = undefined;
        setDraftFailed(false);
        setData(null);
        setLaunchEvent(null);
        setEntryGate(false);
        setOnboardingStarted(false); setStopNow(false); setEntryApproved(false); setOnlyOpenEvents(false);
        setInitialEvent(undefined);
        intendedSection.current = null;
        setStatus("loading");
        setActionError("");
        const app = await loadTelegramWebApp(controller.signal);
        if (controller.signal.aborted) return;
        if (!app?.initData) {
          discardDraft();
          setStatus("outside");
          return;
        }
        if (!root.current) return;
        markMiniApp("sdk-ready");
        const boundInitData = app.initData;
        bridge.current = connectMiniAppBridge(app, root.current, (state) => {
          if (state.active && app.initData !== boundInitData) {
            // Invalidate immediately, before React schedules the next effect.
            discardDraft(); controller.abort(); bootSequence.current++; instanceCache.clear(); cancelMutations();
            setBusy(false); setDirty(false); setSaved(false);
            tag.current = undefined; setData(null); setStatus("loading"); setRetry(n => n + 1); return;
          }
          if (root.current) {
            root.current.dataset.platform = state.platform;
            root.current.dataset.active = String(state.active);
          }
        });
        setBridgeVersion((previous) => previous + 1);
        const params = new URL(window.location.href).searchParams;
        const hints = Object.fromEntries(["event", "campaign", "section", "view"].flatMap(key => {
          const value = params.get(key);
          return value && (key !== "section" || value === "kids") && (key !== "view" || value === "events") ? [[key, value]] : [];
        }));
        markMiniApp("start-request");
        const result = await miniAppRequest<ProfileResponse & {launchEvent: MiniAppLaunch["event"]; homeEvents: MiniAppEvent[]; destination: string; eventUnavailable: boolean}>("start", {
          body: { initData: bridge.current.rawInitData(), ...hints }, signal: controller.signal,
        });
        markMiniApp("start-response");
        if (!controller.signal.aborted && sequence === bootSequence.current) {
          if (result.data.newUser || result.data.summary.nextStep === "profile") {
            try {
              const store = await openQuestionnaireDraft(boundInitData, result.data.profileVersion, controller.signal);
              if (controller.signal.aborted || sequence !== bootSequence.current) return;
              draft.current = store;
              const saved = store?.restored;
              if (result.data.newUser && saved?.answers) {
                localAnswers.current = saved.answers;
                result.data = { ...result.data, ...continueQuestionnaire(result.data, saved.answers) };
              }
              if (saved && result.data.summary.nextStep === "profile") {
                localFields.current = saved.fields;
                setOnboardingStarted(true);
              }
            } catch {
              if (controller.signal.aborted || sequence !== bootSequence.current) return;
              discardDraft(); setDraftFailed(true);
            }
          } else discardDraft();
          const kidsRequested = result.data.destination === "kids";
          const launch = result.data.launchEvent;
          if (launch) {
            const url = new URL(window.location.href); url.searchParams.set("event", launch.id);
            window.history.replaceState(window.history.state, "", url);
          }
          if (result.data.destination === "home") instanceCache.seed("events?preview=home", {events:result.data.homeEvents});
          if (controller.signal.aborted || sequence !== bootSequence.current) return;
          accept(result);
          setLaunchEvent(launch);
          setInitialEvent(launch?.id);
          intendedSection.current = !launch && kidsRequested ? "kids" : launch || params.get("view")==="events"?"events":null;
          setView(launch ? "events" : intendedSection.current ?? (params.get("view") === "events" ? "events" : null));
          if (result.data.eventUnavailable) setActionError("event_unavailable");
          markMiniApp("ready");
          setStatus("ready");
        }
      })().catch((error) => {
        if (!controller.signal.aborted) {
          if (error instanceof MiniAppRequestError && [401, 403].includes(error.status)) discardDraft();
          setActionError(
            error instanceof MiniAppRequestError ? error.code : "generic",
          );
          setStatus("error");
        }
      });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
      cancelMutations();
      instanceCache.clear();
      bridge.current?.dispose();
      bridge.current = null;
    };
  }, [retry, accept, instanceCache, cancelMutations, discardDraft]);
  useEffect(() => {
    if (status !== "ready" || screen !== "home") return;
    const preload = () => { void Promise.all([import("./events"), import("./kids")]).catch(() => {}); };
    if (window.requestIdleCallback) { const id=window.requestIdleCallback(preload,{timeout:1500}); return () => window.cancelIdleCallback(id); }
    const timer=setTimeout(preload,500); return () => clearTimeout(timer);
  }, [status, screen]);
  const navigate = useCallback(
    (next: "profile" | "filter" | "events" | "registrations" | "kids" | null) => {
      if (busy || (dirty && !window.confirm(copy.unsaved))) return;
      const preserveOnboarding = onboardingStarted && (next === "filter" || next === "profile");
      if (next === "kids") {
        intendedSection.current = "kids";
        const url = new URL(window.location.href);
        url.searchParams.set("section", "kids");
        url.searchParams.delete("event");
        url.searchParams.delete("campaign");
        window.history.replaceState(window.history.state, "", url);
      } else if (next === null || data?.summary.nextStep === "home" ||
        (next !== "filter" && next !== "profile" && next !== null)) {
        intendedSection.current = null;
        const url = new URL(window.location.href);
        if (url.searchParams.has("section")) {
          url.searchParams.delete("section");
          window.history.replaceState(window.history.state, "", url);
        }
      }
      if (next === null || next === "events" || next === "registrations") {
        const url = new URL(window.location.href);
        url.searchParams.delete("event"); url.searchParams.delete("campaign");
        if (next === "events") url.searchParams.set("view", "events"); else url.searchParams.delete("view");
        window.history.replaceState(window.history.state, "", url);
      }
      // Editing/backtracking inside onboarding must retain the ad destination.
      if (next === null || (next === "profile" && !preserveOnboarding) || !launchEvent || data?.summary.nextStep === "home" ||
        (next !== "filter" && next !== "profile" && next !== null)) {
        setInitialEvent(undefined);
        setLaunchEvent(null);
      }
      setDirty(false); if (!preserveOnboarding) setEntryApproved(false);
      setOnboardingStarted(preserveOnboarding || next === "profile");
      setView(next);
      setSaved(false);
      setActionError("");
      window.scrollTo({ top: 0, behavior: "instant" });
    },
    [busy, dirty, copy.unsaved, launchEvent, data?.summary.nextStep, onboardingStarted],
  );
  const canGoBack = status === "ready" && !!view && !mandatory;
  useEffect(
    () =>
      bridge.current?.back(
        canGoBack
          ? () => {
              if (nestedBack.current) nestedBack.current();
              else navigate(null);
            }
          : null,
      ),
    [canGoBack, navigate, bridgeVersion],
  );
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  function assertCurrentMutation(controller?: AbortController) {
    if (activeSequence !== bootSequence.current || controller?.signal.aborted) throw new DOMException("Aborted", "AbortError");
  }
  function beginMutation() {
    assertCurrentMutation();
    const controller = new AbortController(); mutations.current.add(controller); return controller;
  }
  async function save(input: unknown, filterOnly: boolean) {
    const controller = beginMutation();
    setBusy(true);
    try {
      if (!data) throw new MiniAppRequestError(401, "unauthenticated");
      if (data.newUser && filterOnly) {
        // Until the complete eligible form is submitted there is no database identity.
        const { draftAnswers } = await import("@/lib/telegram/miniapp-draft-schema");
        assertCurrentMutation(controller);
        const answers = draftAnswers.parse(input);
        localAnswers.current = answers;
        const next = continueQuestionnaire({ ...data, ok: true }, answers);
        if (!next.permissions.canEditChildren && localFields.current) delete localFields.current.childrenData;
        saveFields(localFields.current);
        setData(next);
        setView("profile");
        setOnboardingStarted(true);
        window.scrollTo({top: 0, behavior: "instant"});
        return;
      }
      const persist = () =>
        miniAppRequest<ProfileResponse>(filterOnly ? "filter" : "profile", {
          body: data.newUser ? {
            initData: bridge.current?.rawInitData(),
            answers: { affiliation: data.profile.affiliation, gender: data.profile.gender,
              ...(data.profile.affiliation === "giyur" ? {giyurStage: data.profile.giyurStage} : {}) },
            profile: input,
          } : input,
          tag: data.newUser ? undefined : tag.current,
          signal: controller.signal,
        });
      let result;
      try {
        result = await persist();
      } catch (error) {
        if (
          !(error instanceof MiniAppRequestError) ||
          data.newUser || error.status !== 401 ||
          !bridge.current
        )
          throw error;
        instanceCache.clear();
        assertCurrentMutation(controller);
        await miniAppRequest("start", {
          body: { initData: bridge.current.rawInitData() },
          signal: controller.signal,
        });
        assertCurrentMutation(controller);
        result = await persist();
      }
      assertCurrentMutation(controller);
      discardDraft();
      if (result.data.summary.nextStep === "profile" && bridge.current && launchSignal.current) {
        // The server just committed a new filter revision for a returning user.
        // Use that revision for subsequent edits, never restore the previous one.
        draft.current?.dispose();
        draft.current = undefined;
        try {
          const store = await openQuestionnaireDraft(bridge.current.rawInitData(), result.data.profileVersion, launchSignal.current);
          assertCurrentMutation(controller);
          draft.current = store;
        } catch {
          assertCurrentMutation(controller);
          setDraftFailed(true);
        }
      }
      accept(result);
      instanceCache.invalidate("events", "registrations", "kids");
      setDirty(false);
      const admitted = result.data.summary.nextStep === "home";
      setSaved(admitted);
      if (admitted) {
        setLaunchEvent(null);
        setEntryApproved(false);
        setInitialEvent(undefined);
        setOnboardingStarted(false);
        setOnlyOpenEvents(false);
        intendedSection.current = null;
        const url = new URL(window.location.href);
        for (const key of ["event", "campaign", "view", "section"]) url.searchParams.delete(key);
        window.history.replaceState(window.history.state, "", url);
      }
      setView(null);
      window.scrollTo({ top: 0, behavior: "instant" });
    } finally {
      mutations.current.delete(controller);
      if (activeSequence === bootSequence.current) setBusy(false);
    }
  }
  function stopRegistration() {
    discardDraft();
    if (data?.newUser) {
      setData({ ...data,
        profile: { ...data.profile, affiliation: null, gender: null, giyurStage: null },
        summary: { ...data.summary, filterCompleted: false, affiliation: null,
          questionnaireStatus: "required", nextStep: "filter" },
        permissions: { canEditChildren: false, needsGiyurStage: false },
      });
    }
    setStopNow(true);
    setView(null);
    setSaved(false);
    setActionError("");
    window.scrollTo({ top: 0, behavior: "instant" });
    if (data && !data.newUser && data.profile.affiliation !== "none") {
      void save({affiliation: "none"}, true).catch(() => setActionError("generic"));
    }
  }
  async function logout() {
    if (activeSequence !== bootSequence.current) return;
    if (dirty && !window.confirm(copy.unsaved)) return;
    const controller = beginMutation();
    setBusy(true);
    setActionError("");
    try {
      await miniAppRequest("logout", { body: {}, signal: controller.signal });
      assertCurrentMutation(controller);
      discardDraft();
      instanceCache.clear();
      setData(null);
      tag.current = undefined;
      setView(null);
      intendedSection.current = null;
      setDirty(false);
      setStatus("logout");
    } catch {
      if (activeSequence === bootSequence.current) setActionError("generic");
    } finally {
      mutations.current.delete(controller);
      if (activeSequence === bootSequence.current) setBusy(false);
    }
  }
  async function saveKidsChildren(children: ChildValue[], expectedVersion: string) {
    if (!data || data.profileVersion !== expectedVersion) throw new MiniAppRequestError(409, "profile_changed");
    const controller = beginMutation();
    const { affiliation: _affiliation, gender: _gender, giyurStage: _stage, ...fields } = data.profile;
    setBusy(true);
    try {
      const result = await miniAppRequest<ProfileResponse>("profile", { body: { ...fields, hasChildren: children.length > 0, childrenData: children }, tag: expectedVersion, signal: controller.signal });
      assertCurrentMutation(controller);
      accept(result); instanceCache.invalidate("events", "registrations", "kids"); setDirty(false); return result.data;
    } finally { mutations.current.delete(controller); if (activeSequence === bootSequence.current) setBusy(false); }
  }
  const title =
    screen === "filter"
      ? copy.filterTitle
      : screen === "profile"
        ? data?.summary.nextStep === "home"
          ? copy.editTitle
          : copy.profileTitle
        : copy.resourcesTitle;
  return (
    <div
      ref={root}
      className="miniapp"
      data-menorah-surface="miniapp"
      data-screen={status === "ready" ? screen : status}
      lang={language}
      dir={"ltr"}
    >
      <div className="miniapp-frame">
        <MiniAppHeader />
        {preview && <p className="miniapp-preview">{copy.preview}</p>}
        <main className="miniapp-content miniapp-enter" key={status === "ready" ? screen : status}>
          {status === "loading" ? (
            <MiniAppSplash copy={copy} />
          ) : status === "outside" ||
            status === "error" ||
            status === "logout" ? (
            <section className="miniapp-panel miniapp-state">
              <div className="miniapp-emblem">
                <HeartHandshake size={30} aria-hidden="true" />
              </div>
              <h1>
                {status === "outside"
                  ? copy.openTitle
                  : status === "logout"
                    ? copy.loggedOut
                    : copy.errorTitle}
              </h1>
              {status !== "logout" && (
                <p className="miniapp-muted">
                  {status === "outside"
                    ? copy.openBody
                    : (copy.errors[actionError as keyof typeof copy.errors] ??
                      copy.errorBody)}
                </p>
              )}
              <button
                type="button"
                className="miniapp-primary"
                onClick={() => setRetry((previous) => previous + 1)}
              >
                {status === "logout" ? copy.loginAgain : copy.retry}
              </button>
              <MiniAppContact />
            </section>
          ) : data && screen === "entry" && launchEvent ? (
            <><WelcomeCard language={language} /><EventEntry event={launchEvent} language={language} gate={entryGate} onProceed={(assessment) => {
              if (activeSequence !== bootSequence.current) return;
              setEntryApproved(true); setOnboardingStarted(true);
              if (!assessment.profileRequired) { setInitialEvent(launchEvent.id); setView("events"); }
              window.scrollTo({ top: 0, behavior: "instant" });
            }} onOpenEvents={() => { setOnlyOpenEvents(true); navigate("events"); }} /></>
          ) : data && screen === "home" ? (
            <>
              <WelcomeCard language={language} firstName={data.profile.firstName} />
              <EventListSection initialEvents={instanceCache.peek<{events:MiniAppEvent[]}>("events?preview=home")?.events ?? null} cache={instanceCache} language={language} onSelect={id => { setInitialEvent(id); setView("events"); window.scrollTo({ top: 0, behavior: "instant" }); }} onAll={() => navigate("events")} />
              <MenorahKidsEntry onOpen={() => navigate("kids")} />
              {saved && <p role="status" className="miniapp-success">{copy.saved}</p>}
              {data.summary.nextStep === "home" && <ProfileStatusCard language={language} childrenAllowed={data.permissions.canEditChildren} />}
              <div className="miniapp-actions">
                <ActionCard icon={UserRound} onClick={() => navigate("profile")}>{copy.profile}</ActionCard>
                <ActionCard icon={Ticket} onClick={() => navigate("registrations")}>{eventCopy[language].registrations}</ActionCard>
              </div>
              <MiniAppContact card />
              <button className="miniapp-text-action self-start" disabled={busy} onClick={() => void logout()}><LogOut size={17} aria-hidden="true" />{copy.logout}</button>
            </>
          ) : data && screen === "kids" ? (
            <><button type="button" className="miniapp-text-action" onClick={() => navigate(null)}>На главную</button><MiniAppKids profile={data} onSaveChildren={saveKidsChildren} cache={instanceCache} onSnapshot={kidsSnapshot} onDirty={setDirty} onNested={onNested} /></>
          ) : data && (screen === "events" || screen === "registrations") ? (
            <>
            <p className="miniapp-helper">{uiCopy.identity}</p>
            {saved && launchEvent && <p role="status" className="miniapp-success" data-onboarding-complete>{uiCopy.ready}</p>}
            <Suspense fallback={launchEvent ? <EventLaunchPreview event={launchEvent} language={language} /> : <EventSkeleton label="Загружаем…" />}><MiniAppEvents
              key={screen}
              initialEvent={initialEvent}
              initialPreview={launchEvent}
              initialOpenOnly={onlyOpenEvents}
              initialRegistrationOpen={entryApproved && data.summary.profileComplete && !!initialEvent}
              language={language}
              mode={screen}
              onNested={onNested}
              openPayment={(url) => bridge.current?.openLink(url)}
              cache={instanceCache}
              onProfileChanged={updateProfile}
              onRequireProfile={(event) => {
                if (activeSequence !== bootSequence.current) return;
                const url = new URL(window.location.href); url.searchParams.set("event", event.id); url.searchParams.delete("section"); url.searchParams.delete("campaign"); window.history.replaceState(window.history.state, "", url);
                setEntryApproved(true); setLaunchEvent({ ...event, lead: event.description?.replace(/<[^>]*>/g, "").slice(0, 280) ?? "" });
                setInitialEvent(event.id); setOnboardingStarted(true);
                setView(!data.summary.filterCompleted ? "filter" : "profile");
              }}
            /></Suspense>
            </>
          ) : data && stopped ? (
            <section className="miniapp-panel">
              <RegistrationStopped pending={busy} onChange={() => {
                setStopNow(false); setView("filter"); setOnboardingStarted(true); setActionError("");
                window.scrollTo({top: 0, behavior: "instant"});
              }} />
              {!data.newUser && <button type="button" className="miniapp-text-action mt-5" disabled={busy} onClick={() => void logout()}>{copy.logout}</button>}
            </section>
          ) : data ? (
            <section className="miniapp-panel">
              {canGoBack && (
                <button
                  type="button"
                  className="miniapp-text-action mb-5"
                  disabled={busy}
                  onClick={() => navigate(null)}
                >
                  {copy.back}
                </button>
              )}
              {!mandatory&&<div className="miniapp-intro">
                {data.summary.nextStep !== "home" && screen !== "resources" && <p className="miniapp-helper">{uiCopy.identity}</p>}
                <p className="miniapp-eyebrow">
                  {screen === "filter"
                    ? uiCopy.step1
                    : screen === "profile"
                      ? data.summary.nextStep === "home" ? copy.stepProfile : uiCopy.step2
                      : copy.brand}
                </p>
                <h1>{title}</h1>
                <p className="miniapp-muted">
                  {screen === "filter"
                    ? copy.filterIntro
                    : screen === "profile"
                      ? copy.profileIntro
                      : copy.resourcesIntro}
                </p>
              </div>}
              {mandatory && <><QuestionnaireIntro resume={data.summary.questionnaireStatus !== "required"} />{!data.newUser && <button type="button" disabled={busy} onClick={()=>void logout()} className="underline">{copy.logout}</button>}</>}
              <div id="questionnaire" className="scroll-mt-6 mt-5" />
              {screen === "filter" ? (
                <FilterForm
                  data={data}
                  onStop={stopRegistration}
                  copy={copy}
                  onSave={(input) => save(input, true)}
                />
              ) : screen === "profile" ? (
                <>
                  <MiniAppProfileForm
                    data={data}
                    copy={copy}
                    onDirty={setDirty}
                    draft={mandatory ? localFields.current : undefined}
                    onDraft={mandatory ? saveFields : undefined}
                    onSave={(input) => save(input, false)}
                  />
                  {draftFailed && mandatory && <p role="status" className="miniapp-muted">Черновик недоступен. Заполните анкету до перезагрузки страницы.</p>}
                  {!mandatory && !data.newUser && <VideoPreference data={data} update={changes => setData(current => current && { ...current, ...changes })} />}
                  <button
                    type="button"
                    className="miniapp-text-action mt-5"
                    disabled={busy}
                    onClick={() => navigate("filter")}
                  >
                    {copy.changeFilter}
                  </button>
                </>
              ) : null}
            </section>
          ) : null}
          {status === "ready" && actionError && (
            <p role="alert" className="miniapp-error">
              {actionError === "event_unavailable" ? uiCopy.unavailable : copy.errors[actionError as keyof typeof copy.errors] ?? copy.errors.generic}
            </p>
          )}
        </main>
        {status === "ready" && data && !mandatory && !stopped && (
          <BottomNav language={language} view={view === "filter" ? "profile" : view ?? intendedSection.current} navigate={navigate} />
        )}
      </div>
    </div>
  );
}

function VideoPreference({ data, update }: {
  data: MiniAppProfileData;
  update: (changes: Pick<MiniAppProfileData, "announcementStatus" | "videoNotifications">) => void;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const subscribed = data.announcementStatus === "subscribed";
  const blocked = data.announcementStatus === "blocked";
  async function save(enabled: boolean, videos: boolean) {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const { data: result } = await miniAppRequest<{
        status: MiniAppProfileData["announcementStatus"];
        videoNotifications: boolean;
      }>("subscription", {body: {subscribed: enabled, videoNotifications: videos}});
      update({ announcementStatus: result.status, videoNotifications: result.videoNotifications });
      setMessage(result.status === "blocked" ? "Разблокируйте бота в Telegram." : "Настройки сохранены.");
    } catch {
      setMessage("Не удалось изменить подписку. Попробуйте ещё раз.");
    } finally {
      setPending(false);
    }
  }
  if (!data.announcementStatus) return (
    <p data-video-preferences role="status">Не удалось узнать статус анонсов. Откройте приложение ещё раз.</p>
  );
  return (
    <fieldset data-video-preferences disabled={pending || blocked} className="mt-6 space-y-2 border-t pt-4">
      <legend className="pt-5 font-bold">Уведомления в Telegram</legend>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-[#ffb800]" checked={subscribed} onChange={event => void save(event.target.checked, false)} />
        Подписка на рассылки
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-[#ffb800]" disabled={!subscribed} checked={subscribed && data.videoNotifications} onChange={event => void save(true, event.target.checked)} />
        Новые видео
      </label>
      {!subscribed && <p className="text-sm">{blocked ? "Сначала разблокируйте бота в Telegram." : "Для уведомлений об уроках сначала включите подписку."}</p>}
      <p role="status" className="text-sm">{pending ? "Сохраняем…" : message}</p>
    </fieldset>
  );
}
