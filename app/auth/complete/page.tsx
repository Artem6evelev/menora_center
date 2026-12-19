import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { currentCommunityUser } from '@/lib/community/server';
import { registrationUrl } from '@/lib/community/policy';
import { readJourney } from '@/lib/community/journey';
import FinishRegistration from '@/components/community/finish-registration';
import { readyForRegistration } from '@/lib/community/draft-progress';
import { bindRegistrationAttempt } from '@/lib/community/drafts';
import { interestVisitor } from '@/lib/events/http';
import { linkVisitorInterests } from '@/lib/events/interests';
import { db } from '@/lib/db';
import { canEnterDashboard, hasQuestionnaireData } from '@/lib/community/questionnaire';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ returnTo?: string; registration?: string; draft?: string }> }) {
  const query = await searchParams, { userId } = await auth();
  const { draft, target } = await readJourney(query, userId);
  const suffix = draft ? `&draft=${draft.id}` : '';
  if (!userId) redirect(`/sign-in?returnTo=${encodeURIComponent(target)}${suffix}`);
  if (draft && !await bindRegistrationAttempt(draft.id, userId)) redirect('/register?notice=attempt-unavailable');
  const profile = await currentCommunityUser();
  const visitor = await interestVisitor();
  if (profile && visitor.hash) await db.transaction(tx => linkVisitorInterests(tx, visitor.hash, profile));
  if (canEnterDashboard(profile)) redirect("/dashboard");
  if (!hasQuestionnaireData(profile) && draft && !draft.consumedAt && readyForRegistration(draft.payload)) {
    return <FinishRegistration draftId={draft.id} />;
  }
  redirect(`${registrationUrl(target)}${suffix}`);
}
