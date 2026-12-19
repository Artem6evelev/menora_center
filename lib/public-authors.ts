import "server-only";
import { and, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  authorProfiles as profiles,
  authorSlugAliases,
  users,
  videos,
} from "@/lib/db/schema";
import { coverUrl, safeLink, thumbnail, watchUrl, youtubeId } from "@/lib/media";
import { requireStaff } from "@/lib/community/server";

type Reader = Pick<typeof db, "select">;

// These catalog checks work before the two migrations and never bind a missing column.
export async function mediaReady(connection: Reader = db) {
  const [row] = await connection
    .select({
      ready: sql<boolean>`to_regclass('public.author_slug_aliases') is not null
      and not exists (
        select 1 from (values
          ('author_profiles','display_name'), ('author_profiles','photo_url'),
          ('videos','author_profile_id'), ('videos','youtube_id'),
          ('videos','first_published_at'), ('telegram_broadcasts','video_id'),
          ('telegram_contacts','video_notifications')
        ) req(tbl,col)
        where not exists (select 1 from pg_attribute a
          where a.attrelid=to_regclass('public.'||req.tbl)
            and a.attname=req.col and not a.attisdropped)
      )`,
    })
    .from(sql`(select 1) as schema_probe`);
  return row.ready;
}

const name = sql<string | null>`coalesce(
    nullif(btrim(to_jsonb(${profiles})->>'display_name'), ''),
    nullif(btrim(concat_ws(' ',${users.firstName},${users.lastName})), '')
  )`;
const photo = sql<string | null>`coalesce(
    nullif(btrim(to_jsonb(${profiles})->>'photo_url'), ''), ${users.imageUrl}
  )`;

const listed = and(
  eq(profiles.isActive, true),
  or(
    isNull(profiles.userId),
    and(isNotNull(users.id), isNull(users.identityDisabledAt)),
  ),
);

// Server only. userId is exclusively for joining existing articles.
export async function publicAuthors(slug?: string, connection: Reader = db) {
  let match = slug === undefined ? undefined : eq(profiles.slug, slug);
  if (slug && (await mediaReady(connection))) {
    match = or(
      match,
      sql`exists (select 1 from ${authorSlugAliases}
      where ${authorSlugAliases.slug}=${slug} and ${authorSlugAliases.profileId}=${profiles.id})`,
    );
  }
  const rows = await connection
    .select({
      id: profiles.id,
      userId: profiles.userId,
      slug: profiles.slug,
      displayName: name,
      photoUrl: photo,
      shortBio: profiles.shortBio,
      donationLink: profiles.donationLink,
      websiteUrl: profiles.websiteUrl,
      facebookUrl: profiles.facebookUrl,
      instagramUrl: profiles.instagramUrl,
      youtubeUrl: profiles.youtubeUrl,
      telegramUrl: profiles.telegramUrl,
    })
    .from(profiles)
    .leftJoin(users, eq(users.id, profiles.userId))
    .where(and(listed, match))
    .orderBy(desc(profiles.createdAt));
  return rows.map((row) => ({
    ...row,
    displayName: row.displayName || "Автор",
    photoUrl: safeLink(row.photoUrl),
    donationLink: safeLink(row.donationLink),
    websiteUrl: safeLink(row.websiteUrl),
    facebookUrl: safeLink(row.facebookUrl),
    instagramUrl: safeLink(row.instagramUrl),
    youtubeUrl: safeLink(row.youtubeUrl),
    telegramUrl: safeLink(row.telegramUrl),
  }));
}

// News authors remain account-based. Independent lecturers are not valid news owners.
export async function linkedNewsAuthors() {
  await requireStaff();
  const rows = await db
    .select({ id: users.id, name })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(isNull(users.identityDisabledAt));
  return rows.map((row) => ({ id: row.id, name: row.name || "Без имени" }));
}

export type PublicVideo = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  link: string;
  youtubeId: string;
  imageUrl: string;
  publishedAt: Date | null;
  authorSlug: string | null;
  speaker: string | null;
  authorPhoto: string | null;
};

export async function publicVideos(
  id?: string,
  connection: Reader = db,
): Promise<PublicVideo[]> {
  if (
    id !== undefined &&
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
  )
    return [];
  // The former publisher marked old videos with created_at for deduplication.
  // Never present this proxy as an actual publication time.
  const first = sql<string | null>`nullif(
    (to_jsonb(${videos})->>'first_published_at')::timestamptz,
    ${videos.createdAt} at time zone 'UTC'
  )`;
  const explicitProfile = sql`(to_jsonb(${videos})->>'author_profile_id')::uuid`;
  // After migration an unmatched legacy owner stays quarantined. Creating
  // an unrelated profile later must never make the old material public.
  const rows = await connection
    .select({
      id: videos.id,
      title: videos.title,
      description: videos.description,
      category: videos.category,
      link: videos.link,
      imageUrl: videos.imageUrl,
      storedKey: sql<string | null>`to_jsonb(${videos})->>'youtube_id'`,
      first,
      authorSlug: profiles.slug,
      speaker: name,
      authorPhoto: photo,
    })
    .from(videos)
    .leftJoin(
      profiles,
      sql`case when to_jsonb(${videos}) ? 'author_profile_id'
      then ${profiles.id} = ${explicitProfile} and ${profiles.userId} is not distinct from ${videos.authorId}
      else ${profiles.userId} = ${videos.authorId} end`,
    )
    .leftJoin(users, eq(users.id, profiles.userId))
    .where(
      and(
        id === undefined ? undefined : eq(videos.id, id),
        eq(videos.status, "published"),
        eq(videos.isPublished, true),
        or(and(isNull(videos.authorId), isNull(explicitProfile)), listed),
      ),
    )
    .orderBy(
      desc(sql`coalesce(${first},${videos.createdAt} at time zone 'UTC')`),
      desc(videos.id),
    );
  return rows.flatMap(({ first, storedKey, ...row }) => {
    const key = youtubeId(row.link);
    if (!key || (storedKey && key !== storedKey)) return [];
    return [
      {
        ...row,
        youtubeId: key,
        link: watchUrl(key),
        imageUrl: coverUrl(row.imageUrl) || thumbnail(key),
        publishedAt: first ? new Date(first) : null,
        authorPhoto: safeLink(row.authorPhoto),
      },
    ];
  });
}
