type CoverActor = {
  id: string;
  role: string | null;
  identityDisabledAt: Date | string | null;
};

type CoverAuthor = {
  id: string;
  userId: string | null;
  isActive: boolean;
};

type CoverVideo = {
  id: string;
  authorProfileId: string | null;
  authorId: string | null;
  status: string | null;
};

export type LessonCoverContext = {
  actor: CoverActor | null;
  authorProfile?: CoverAuthor | null;
} & (
  | { mode: "create"; video?: null }
  | { mode: "edit"; video: CoverVideo | null }
);

function hasId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * The server determines the operation and loads all rows from the database.
 * Check before upload and recheck on the target row when applying a cover.
 * "create" must only be used for a new draft, never as an edit fallback.
 */
export function canManageLessonCover({
  mode, actor, authorProfile, video,
}: LessonCoverContext): boolean {
  if (!actor || !hasId(actor.id) || actor.identityDisabledAt !== null) return false;
  if (mode === "create") {
    if (video != null) return false;
  } else if (mode !== "edit" || !video || !hasId(video.id)) {
    return false;
  }

  if (actor.role === "superadmin") return true;
  if (
    actor.role !== "author" ||
    authorProfile?.isActive !== true ||
    !hasId(authorProfile.id) ||
    authorProfile.userId !== actor.id
  ) return false;

  if (mode === "create") return true;
  if (!video || (video.status !== "draft" && video.status !== "rejected")) return false;

  // Only an explicit SQL NULL allows the legacy user link. An omitted FK
  // might conceal a different or independent lecturer.
  return video.authorProfileId === null
    ? video.authorId === actor.id
    : video.authorProfileId === authorProfile.id;
}
