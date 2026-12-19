import "server-only";
import type { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { hasQuestionnaireData } from "./questionnaire";
import { communityAccess, FILTER_VERSION } from "./policy";
import { fullProfileInput, filterInput } from "./validation";
import { preserveChildHistory } from "./history";
import { prepareChildren } from "./children";
import { CommunityError } from "./errors";
import { cityLabel, localityById } from "./cities";


type ProfileTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Identity = {
  firstName: string | null;
  lastName: string | null;
  id: string;
  imageUrl: string;
  primaryEmailAddressId: string | null;
  emailAddresses: { id: string; emailAddress: string }[];
};

/** Stop an existing registration without creating a user or marking the questionnaire complete. */
export async function recordRegistrationStop(tx: ProfileTransaction, userId: string, raw: unknown) {
  const input = filterInput.parse(raw);
  if (input.affiliation !== "none") throw new CommunityError("Проверьте ответ");
  const [owner] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!owner || owner.identityDisabledAt) throw new CommunityError("Нет доступа к профилю");
  if (owner.filterRevision !== input.expectedRevision) throw new CommunityError("Анкета уже изменена. Обновите страницу.");
  if (owner.affiliation === "none") return owner;
  const [updated] = await tx.update(users).set({
    affiliation: "none", filterRevision: owner.filterRevision + 1,
    filterVersion: null, filterCompletedAt: null,
  }).where(eq(users.id, userId)).returning();
  return updated;
}

export async function writeCommunityProfile(tx: ProfileTransaction, identity: Identity, raw: unknown, submittedAt?: Date) {
  // Reject every non-registering branch before the very first INSERT.
  const parsed = fullProfileInput.parse(raw);
  const userId = identity.id;
  const email = identity.emailAddresses.find(item => item.id === identity.primaryEmailAddressId)?.emailAddress || identity.emailAddresses[0]?.emailAddress;
  if (!email) throw new CommunityError("В аккаунте отсутствует email");
  // The stable Clerk ID and the primary key serialize concurrent first saves.
  await tx.insert(users).values({ id: userId, email, imageUrl: identity.imageUrl,
    firstName: identity.firstName, lastName: identity.lastName, role: "client" }).onConflictDoNothing();
  const saved = await writeCanonicalCommunityProfile(tx, userId, parsed, submittedAt, email);
  return { ...saved, email };
}

/** Shared profile writer; authentication belongs to the website/Mini App adapter.
 * An absent email leaves the canonical nullable address untouched. No messages are sent here. */
export async function writeCanonicalCommunityProfile(tx: ProfileTransaction, userId: string, raw: unknown,
  submittedAt?: Date, email?: string) {
  const parsed = fullProfileInput.parse(raw);
  const [previous] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!previous) throw new CommunityError("Профиль не найден");
  if (previous.identityDisabledAt) throw new CommunityError("Идентификация аккаунта отключена. Обратитесь к администратору.");
  if (submittedAt) {
    if (hasQuestionnaireData(previous)) throw new CommunityError("В аккаунте уже есть сохранённые данные. Проверьте восстановленные ответы перед явным сохранением.");
  } else if (previous.filterRevision !== parsed.expectedRevision) {
    throw new CommunityError("Анкета уже изменена. Обновите страницу перед сохранением.");
  }
  const filterFields = { affiliation: parsed.affiliation, gender: parsed.gender ?? previous.gender,
    giyurStage: parsed.affiliation === "giyur" && "giyurStage" in parsed ? parsed.giyurStage : null,
    filterVersion: FILTER_VERSION, filterCompletedAt: new Date(), filterRevision: previous.filterRevision + 1,
    isProfileComplete: true };
  let fields: Record<string, unknown> = { ...filterFields, ...(email !== undefined ? { email } : {}) };
  {
    const data = parsed;
    const city = data.cityId ? localityById(data.cityId) : null;
    if (data.cityId && (!city || data.city !== cityLabel(city))) throw new CommunityError("Выберите город из справочника заново");
    if (!city && (previous.cityId || !previous.city || data.city !== previous.city)) throw new CommunityError("Выберите город из справочника");
    const eligibleMother = communityAccess({ ...previous, ...filterFields }).canManageChildren;
    if (!eligibleMother && data.childrenData?.length) throw new CommunityError("Добавление детей доступно только с профиля еврейской мамы");
    const children = eligibleMother && data.childrenData !== undefined
      ? prepareChildren(userId, data.childrenData, previous.childrenData) : previous.childrenData;
    fields = { ...fields, firstName: data.firstName, lastName: data.lastName, phone: data.phone,
      dateOfBirth: new Date(data.dateOfBirth + "T00:00:00Z"), city: city ? cityLabel(city) : previous.city, cityId: city?.id || null,
      maritalStatus: data.maritalStatus, spouseName: data.maritalStatus === "married" ? data.spouseName ?? null : null,
      hasChildren: data.hasChildren, childrenData: children, agreedToPrivacy: true,
      source: data.source !== undefined ? data.source : previous.source };
    await preserveChildHistory(tx, userId, previous.childrenData);
  }
  await tx.update(users).set(fields).where(eq(users.id, userId));
  const access = communityAccess({ ...previous, ...filterFields });
  return { revision: filterFields.filterRevision, access, welcome: !previous.agreedToPrivacy, email: email ?? previous.email,
    redirectTo: "/dashboard" };
}
