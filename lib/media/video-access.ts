import "server-only";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { authorProfiles, videos } from "@/lib/db/schema";
import { currentCommunityUser } from "@/lib/community/server";
import { canEnterDashboard } from "@/lib/community/questionnaire";
import { canManageLessonCover } from "./lesson-cover-policy";
import { mediaReady } from "@/lib/public-authors";

// xmin changes on every UPDATE, including an assignment or moderation change.
// Compare as opaque text, never as a timestamp or as proof of ownership.
export const videoColumns = {
  ...getTableColumns(videos),
  revision: sql<string>`"videos".xmin::text`,
};

export async function resolveEditor(scope: "admin" | "author", id: string | null, profileId: string | null) {
  const actor = await currentCommunityUser();
  if (!actor || !canEnterDashboard(actor) ||
      (scope === "admin" ? actor.role !== "superadmin" : actor.role !== "author")) return null;
  if (!await mediaReady()) return null;
  const [profile] = await db.select().from(authorProfiles)
    .where(profileId ? eq(authorProfiles.id, profileId) : eq(authorProfiles.userId, actor.id));
  if (!profile || (scope === "author" && !profile.isActive)) return null;
  const [old] = id ? await db.select(videoColumns).from(videos).where(eq(videos.id, id)) : [];
  if (id && !old) return null;
  const context = old
    ? { mode: "edit" as const, actor, authorProfile: profile, video: old }
    : { mode: "create" as const, actor, authorProfile: profile };
  if (!canManageLessonCover(context) || (scope === "author" && old?.isPublished)) return null;
  return { actor, profile, old, context };
}
