import { and, eq } from "drizzle-orm";
import { currentCommunityUser } from "@/lib/community/server";
import { canEnterDashboard } from "@/lib/community/questionnaire";
import { db } from "@/lib/db";
import { authorProfiles, videos } from "@/lib/db/schema";
import { isLessonCover } from "@/lib/media";
import { readCover } from "@/lib/media/cover-store";
import { publicVideos } from "@/lib/public-authors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  Vary: "Cookie, Authorization",
};
const unavailable = () => new Response(null, {status:404, headers});

async function visible(url: string) {
  const [video] = await db.select().from(videos).where(eq(videos.imageUrl, url)).limit(1);
  if (!video) return false;
  if (video.status === "published" && video.isPublished) {
    const [listed] = await publicVideos(video.id);
    if (listed?.imageUrl === url) return true;
  }
  const actor = await currentCommunityUser();
  if (!actor || !canEnterDashboard(actor)) return false;
  if (actor.role === "superadmin" || (actor.role === "admin" && video.status === "pending")) return true;
  if (actor.role !== "author") return false;
  if (video.authorProfileId === null && video.authorId !== actor.id) return false;
  const [owned] = await db.select({id:authorProfiles.id}).from(authorProfiles)
    .where(and(eq(authorProfiles.userId,actor.id),eq(authorProfiles.isActive,true),
      video.authorProfileId === null ? undefined : eq(authorProfiles.id,video.authorProfileId)));
  return !!owned;
}

export async function GET(_request: Request, {params}: {params:Promise<{token:string}>}) {
  const url = "/api/lessons/covers/" + (await params).token;
  try {
    if (!isLessonCover(url) || !(await visible(url))) return unavailable();
    const bytes = await readCover(url);
    if (!await visible(url)) return unavailable();
    return new Response(bytes, {headers: {...headers, "Content-Type":"image/jpeg"}});
  } catch {
    console.warn("Обложка урока временно недоступна.");
    return unavailable();
  }
}
