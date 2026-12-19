import "server-only";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { users, telegramContacts } from "@/lib/db/schema";
import { communityAccess, FILTER_VERSION, hasFilterProfile } from "@/lib/community/policy";
import { filterInput, fullProfileInput } from "@/lib/community/validation";
import { recordRegistrationStop, writeCanonicalCommunityProfile } from "@/lib/community/profile-write";
import { profileChildren } from "@/lib/community/children";
import { CommunityError } from "@/lib/community/errors";
import { miniAppQuestionnaire, type MiniAppTransaction, type LockedTransaction, type MiniAppUser } from "./miniapp-user";
import { MiniAppAuthError } from "./miniapp-errors";

const dateOnly = (value: Date | null) => value?.toISOString().slice(0, 10) ?? "";
export const miniAppProfileTag = (user: MiniAppUser) => '"' + createHash("sha256")
  .update(`${user.id}:${user.filterRevision}`).digest("hex") + '"';
const filterFields = filterInput.omit({ expectedRevision: true, returnTo: true }).extend({
  giyurStage: z.enum(["advanced", "completed"]).optional(),
}).strict().refine(value => value.affiliation === "giyur" ? !!value.giyurStage : !value.giyurStage);
const profileFields = fullProfileInput.innerType().omit({ affiliation: true, gender: true, expectedRevision: true,
  returnTo: true, giyurStage: true, source: true });

export async function miniAppProfileData(tx: MiniAppTransaction, user: MiniAppUser) {
  const [contact] = await tx.select({ videoNotifications: telegramContacts.videoNotifications, languageCode: telegramContacts.languageCode, marketingStatus: telegramContacts.marketingStatus }).from(telegramContacts)
    .where(and(eq(telegramContacts.userId, user.id), eq(telegramContacts.isPrimary, true)));
  // Keep the optimistic-lock token with the snapshot. HTTP ETag is a cache validator
  // and can be removed or rewritten by compression/proxies before reaching a WebView.
  return { videoNotifications: contact?.videoNotifications ?? false, newUser: false as boolean, profileVersion: miniAppProfileTag(user), summary: miniAppQuestionnaire(user), languageCode: contact?.languageCode ?? null, announcementStatus: (contact?.marketingStatus ?? "unknown") as "unknown" | "subscribed" | "unsubscribed" | "blocked",
    // Presentation permission for the questionnaire; the shared writer independently enforces it.
    permissions: {
      canEditChildren: communityAccess({ ...user, isProfileComplete: true }).canManageChildren,
      needsGiyurStage: hasFilterProfile(user) && user.affiliation === "giyur" && !user.giyurStage,
    },
    profile: { firstName: user.firstName ?? "", lastName: user.lastName ?? "", phone: user.phone ?? "+972",
      dateOfBirth: dateOnly(user.dateOfBirth), city: user.city ?? "", cityId: user.cityId,
      maritalStatus: user.maritalStatus ?? "", spouseName: user.spouseName ?? "", hasChildren: !!user.hasChildren,
      agreedToPrivacy: user.agreedToPrivacy === true, affiliation: user.affiliation, gender: user.gender, giyurStage: user.giyurStage,
      childrenData: profileChildren(user.id, user.childrenData).map(child => ({ id: child.id, name: child.name,
        dateOfBirth: child.dateOfBirth, gender: (child.gender === "male" || child.gender === "female" ? child.gender : null) as "male" | "female" | null })) } };
}

export async function saveMiniAppProfile(tx: LockedTransaction, user: MiniAppUser, raw: unknown,
  tag: string | null, filterOnly: boolean) {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && Object.prototype.hasOwnProperty.call(raw, "profileVersion")) {
    const { profileVersion, ...fields } = raw as Record<string, unknown>;
    // An explicit body token is authoritative, even when invalid/stale. Never
    // replace it with a newer header or silently refresh it before saving edits.
    tag = typeof profileVersion === "string" ? profileVersion : null;
    raw = fields;
  }
  // The caller holds the canonical user row lock; legacy If-Match clients still
  // use the same exact comparison, with no wildcard/weak matching or blind retry.
  if (tag !== miniAppProfileTag(user)) throw new MiniAppAuthError(409, "profile_changed");
  try {
    if (filterOnly) {
      const input = filterFields.parse(raw);
      if (input.affiliation === "none") {
        return recordRegistrationStop(tx, user.id, { affiliation: "none", expectedRevision: user.filterRevision });
      }
      if (!input.gender) throw new MiniAppAuthError(400, "gender_required");
      await tx.update(users).set({ affiliation: input.affiliation, gender: input.gender ?? user.gender,
        giyurStage: input.giyurStage ?? null,
        filterVersion: FILTER_VERSION, filterCompletedAt: new Date(), filterRevision: user.filterRevision + 1 })
        .where(eq(users.id, user.id));
    } else {
      if (!hasFilterProfile(user) || user.affiliation === "none") throw new MiniAppAuthError(403, "filter_required");
      const input = profileFields.parse(raw);
      // Identity, category, gender, revision and stage come from the locked server profile.
      await writeCanonicalCommunityProfile(tx, user.id, { ...input, affiliation: user.affiliation, gender: user.gender,
        expectedRevision: user.filterRevision, ...(user.affiliation === "giyur" ? { giyurStage: user.giyurStage } : {}) });
    }
  } catch (error) {
    if (error instanceof z.ZodError) throw new MiniAppAuthError(400, "invalid_profile");
    if (error instanceof CommunityError) throw new MiniAppAuthError(400, "invalid_profile");
    throw error;
  }
  const [updated] = await tx.select().from(users).where(eq(users.id, user.id));
  return updated;
}
export type MiniAppProfileData = Awaited<ReturnType<typeof miniAppProfileData>>;

// No synthetic ID, session, account, or contact for an unregistered launch.
export function visitorProfile(person: import("./miniapp-init-data").ValidatedTelegramUser): MiniAppProfileData {
  return {
    videoNotifications: false, newUser: true, profileVersion: "", languageCode: person.languageCode ?? null, announcementStatus: "unknown",
    summary: { firstName: person.firstName, questionnaireStatus: "required", filterCompleted: false,
      profileComplete: false, affiliation: null, nextStep: "filter" },
    permissions: { canEditChildren: false, needsGiyurStage: false },
    profile: { firstName: person.firstName, lastName: person.lastName ?? "", phone: "+972", dateOfBirth: "",
      city: "", cityId: null, maritalStatus: "", spouseName: "", hasChildren: false, agreedToPrivacy: false,
      affiliation: null, gender: null, giyurStage: null, childrenData: [] },
  };
}

const firstSave = z.object({ initData: z.string(), answers: filterFields, profile: profileFields }).strict();
export function parseFirstRegistration(raw: unknown) {
  const result = firstSave.safeParse(raw);
  if (!result.success) throw new MiniAppAuthError(400, "invalid_profile");
  const {initData, answers, profile} = result.data;
  if (answers.affiliation === "none") throw new MiniAppAuthError(403, "registration_stopped");
  const parsed = fullProfileInput.safeParse({ ...profile, ...answers, expectedRevision: 0 });
  if (!parsed.success) throw new MiniAppAuthError(400, "invalid_profile");
  return {initData, input: parsed.data};
}

export async function createRegisteredProfile(tx: LockedTransaction, user: MiniAppUser,
  input: ReturnType<typeof parseFirstRegistration>["input"]) {
  try {
    await writeCanonicalCommunityProfile(tx, user.id, input);
  } catch (error) {
    if (error instanceof CommunityError || error instanceof z.ZodError) throw new MiniAppAuthError(400, "invalid_profile");
    throw error;
  }
  const [saved] = await tx.select().from(users).where(eq(users.id, user.id));
  return saved;
}
