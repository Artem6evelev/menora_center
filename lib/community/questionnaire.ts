import type { users } from "@/lib/db/schema";
import {
  FILTER_VERSION,
  hasFilterProfile,
  isStaff,
  communityAccess,
  registrationStopped,
} from "./policy";
import { fullProfileInput } from "./validation";

type Person = typeof users.$inferSelect;
export type QuestionnaireStatus =
  | "required"
  | "partial"
  | "outdated"
  | "passed";

// A name imported by Clerk or Telegram alone is not questionnaire progress.
export function hasQuestionnaireData(p?: Person | null) {
  return (
    !!p &&
    !!(
      p.affiliation ||
      p.filterVersion != null ||
      p.filterCompletedAt ||
      p.isProfileComplete ||
      p.filterRevision > 0 ||
      p.gender ||
      p.dateOfBirth ||
      p.phone ||
      p.city ||
      p.maritalStatus ||
      p.agreedToPrivacy ||
      p.hasChildren ||
      p.spouseName ||
      p.giyurStage ||
      (Array.isArray(p.childrenData) && p.childrenData.length)
    )
  );
}
export function questionnaireStatus(p?: Person | null): QuestionnaireStatus {
  if (!p || p.identityDisabledAt) return "required";
  if (registrationStopped(p)) return "partial";
  if (
    (p.filterCompletedAt || p.filterVersion != null) &&
    p.filterVersion !== FILTER_VERSION
  )
    return "outdated";
  if (!hasFilterProfile(p))
    return hasQuestionnaireData(p) ? "partial" : "required";
  if (
    !Number.isSafeInteger(p.filterRevision) ||
    p.filterRevision < 0 ||
    !p.filterCompletedAt ||
    !Number.isFinite(new Date(p.filterCompletedAt).getTime())
  )
    return "partial";
  if (!p.isProfileComplete) return "partial";
  const children =
    p.hasChildren &&
    communityAccess(p).canManageChildren &&
    Array.isArray(p.childrenData)
      ? p.childrenData.map((child) => ({
          name: child?.name,
          dateOfBirth: child?.dateOfBirth || child?.birthDate,
        }))
      : undefined;
  const birth =
    p.dateOfBirth instanceof Date && Number.isFinite(p.dateOfBirth.getTime())
      ? p.dateOfBirth.toISOString().slice(0, 10)
      : p.dateOfBirth;
  const validated = fullProfileInput.safeParse({
    affiliation: p.affiliation,
    gender: p.gender,
    expectedRevision: p.filterRevision,
    firstName: p.firstName,
    lastName: p.lastName,
    dateOfBirth: birth,
    phone: p.phone,
    city: p.city,
    cityId: p.cityId,
    maritalStatus: p.maritalStatus,
    spouseName: p.maritalStatus === "married" ? p.spouseName : null,
    hasChildren: p.hasChildren,
    childrenData: children,
    agreedToPrivacy: p.agreedToPrivacy,
    giyurStage: p.affiliation === "giyur" ? p.giyurStage : null,
  });
  return validated.success ? "passed" : "partial";
}
export const canEnterDashboard = (p?: Person | null) =>
  isStaff(p) || questionnaireStatus(p) === "passed";
