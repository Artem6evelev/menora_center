import { z } from 'zod';
import { childInput, fullProfileInput } from './validation';
import { AFFILIATIONS, FILTER_VERSION } from './policy';
export const draftProgressInput = z.object({
  giyurStage: z.enum(["advanced", "completed"]).optional(),
  affiliation: z.enum(AFFILIATIONS).or(z.literal('')).optional(),
  gender: z.enum(['male','female']).or(z.literal('')).optional(),
  firstName: z.string().max(100).optional(), lastName: z.string().max(100).optional(),
  phone: z.string().max(25).optional(), dateOfBirth: z.string().max(10).optional(),
  city: z.string().max(150).optional(), cityId: z.string().regex(/^\d{4}$/).nullable().optional(),
  maritalStatus: z.enum(['single','married','divorced','widowed','']).optional(),
  spouseName: z.string().max(150).nullable().optional(), hasChildren: z.boolean().optional(),
  agreedToPrivacy: z.boolean().optional(), expectedRevision: z.number().int().nonnegative().optional(),
  childrenData: z.array(childInput).max(20).optional(),
}).strict();
export function draftForm(payload: any) { return payload?.form ?? payload; }
// Only an explicit, successfully prepared submission may finish after OAuth.
// Legacy flat payloads and progress-only drafts always require review.
export function draftReady(payload: unknown) {
  return !!payload && typeof payload === "object" && "form" in payload &&
    "ready" in payload && payload.ready === true;
}

// The caller must have verified the HttpOnly attempt token and its expiry.
// Progress-only and legacy payloads may be reviewed, but never start sign-up.
export function readyForRegistration(payload: unknown) {
  return draftReady(payload) && fullProfileInput.safeParse(draftForm(payload)).success;
}

type ProgressDraft = {
  ownerId: string | null;
  consumedAt: Date | null;
  filterVersion: number;
  payload: unknown;
};

/** Only a save by this signed-in member may supersede canonical prefilled fields.
 * Merely arriving with an anonymous OAuth attempt does not prove authorship. */
export function canResumeOwnEdits(
  draft: ProgressDraft | null,
  user: { id: string; filterRevision: number } | null,
) {
  if (!user || !draft || draft.ownerId !== user.id || draft.consumedAt ||
      draft.filterVersion !== FILTER_VERSION) return false;
  const data = draft.payload;
  if (!data || typeof data !== "object" || !("form" in data) ||
      !("identityId" in data) || data.identityId !== user.id ||
      !("ready" in data) || data.ready !== false) return false;
  const result = draftProgressInput.safeParse(data.form);
  return result.success && result.data.expectedRevision === user.filterRevision &&
    result.data.affiliation !== "none";
}
