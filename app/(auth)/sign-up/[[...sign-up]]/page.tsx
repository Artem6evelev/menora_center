import { SignUp } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { readJourney } from "@/lib/community/journey";
import { registrationUrl } from "@/lib/community/policy";
import { readyForRegistration } from "@/lib/community/draft-progress";
import { Logo } from "@/components/Logo";

export default async function SignUpPage({ searchParams }: {
  searchParams: Promise<{ returnTo?: string; registration?: string; draft?: string }>;
}) {
  const { userId } = await auth();
  const { target, draft } = await readJourney(await searchParams, userId);
  const suffix = draft && !draft.consumedAt ? `&draft=${draft.id}` : "";
  const destination = `/auth/complete?returnTo=${encodeURIComponent(target)}${suffix}`;
  if (userId) redirect(destination);
  // Preserve Clerk's continuation step for a verified, submitted questionnaire.
  if (!draft || draft.consumedAt || !readyForRegistration(draft.payload))
    redirect(registrationUrl(target) + suffix);
  return (
    <div className="flex flex-col gap-6 min-h-screen items-center justify-center bg-slate-50 p-4">
      <Logo linked={false} />
      <SignUp forceRedirectUrl={destination} signInUrl={`/sign-in?returnTo=${encodeURIComponent(target)}${suffix}`} />
    </div>
  );
}
