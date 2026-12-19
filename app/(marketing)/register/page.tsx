import { translate } from "@/lib/locale";
import { redirect } from "next/navigation";
import { isStaff } from "@/lib/community/policy";
import {
  questionnaireStatus,
} from "@/lib/community/questionnaire";
import { getEventById } from "@/actions/event";
import ProgramSignOut from "@/components/community/program-sign-out";
import OnboardingForm from "@/components/dashboard/main/onboarding-form";
import { currentCommunityUser } from "@/lib/community/server";
import { auth } from "@clerk/nextjs/server";
import { readJourney } from "@/lib/community/journey";
import { canResumeOwnEdits, draftForm } from "@/lib/community/draft-progress";
import { profileChildren } from "@/lib/community/children";
export const metadata = {
  title: "Регистрационная анкета",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    returnTo?: string;
    resume?: string;
    draft?: string;
    lang?: string;
  }>;
}) {
  const query = await searchParams,
    { userId } = await auth(),
    profile = await currentCommunityUser();
  const lang = "ru";
  const { draft, target } = await readJourney(query, userId);
  const event = target.startsWith("/events/")
    ? await getEventById(target.slice(8))
    : null;
  const candidate =
    draft && !draft.consumedAt ? draftForm(draft.payload) : null;
  const initialDraft =
    candidate &&
    Object.keys(candidate).length &&
    (!profile || candidate.expectedRevision === profile.filterRevision)
      ? candidate
      : null;
  const status = questionnaireStatus(profile);
  if (status === "passed" || isStaff(profile)) redirect("/dashboard");
  const resume =
    status === "partial" ||
    status === "outdated" ||
    !!(
      initialDraft?.affiliation ||
      initialDraft?.firstName ||
      initialDraft?.dateOfBirth ||
      initialDraft?.city
    );

  return (
    <main className="min-h-screen bg-neutral-50 dark:bg-neutral-950 px-4 pt-32 pb-16">
      <OnboardingForm
        key={userId || "guest"}
        userId={userId}
        initialProfile={
          profile
            ? {
                firstName: profile.firstName,
                lastName: profile.lastName,
                phone: profile.phone,
                dateOfBirth: profile.dateOfBirth,
                city: profile.city,
                cityId: profile.cityId,
                maritalStatus: profile.maritalStatus,
                spouseName: profile.spouseName,
                hasChildren: profile.hasChildren,
                agreedToPrivacy: profile.agreedToPrivacy,
                affiliation: profile.affiliation,
                gender: profile.gender,
                giyurStage: profile.giyurStage,
                filterRevision: profile.filterRevision,
                filterVersion: profile.filterVersion,
                filterCompletedAt: profile.filterCompletedAt,
                childrenData: profileChildren(
                  profile.id,
                  profile.childrenData,
                ).map(({ id, name, dateOfBirth, gender }) => ({
                  id,
                  name,
                  dateOfBirth,
                  gender,
                })),
              }
            : null
        }
        eventTitle={event?.title}
        lang={lang}
        resume={resume}
        initialDraft={initialDraft}
        preferDraft={!!initialDraft && canResumeOwnEdits(draft, profile)}
        draftId={draft?.consumedAt ? undefined : draft?.id}
        returnTo={target}
      />
      {userId && (
        <ProgramSignOut>
          <button className="block mx-auto mt-6 underline">
            {translate(lang)("Выйти из аккаунта", "Sign out", "יציאה")}
          </button>
        </ProgramSignOut>
      )}
    </main>
  );
}
