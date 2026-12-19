import type { CommunityProfile } from "@/lib/community/policy";
import { hasFilterProfile } from "@/lib/community/policy";

/** Public viewing is independent of registration. An open event cannot
 * supply an implicit answer or remove the mandatory questionnaire. */
export function needsEventProfile(profile?: CommunityProfile | null) {
  return !profile?.isProfileComplete || !hasFilterProfile(profile) ||
    profile.affiliation === "none" || (profile.affiliation === "giyur" && !profile.giyurStage);
}
