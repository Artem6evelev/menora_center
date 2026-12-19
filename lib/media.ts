import { z } from "zod";

function webUrl(raw: string) {
  if (!/^https:\/\//i.test(raw) || /[\s<>\\"]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.username || url.password || url.port ? null : url;
  } catch {
    return null;
  }
}
export function youtubeId(input: string) {
  const url = webUrl(input.trim());
  if (!url) return null;
  let id: string | undefined;
  if (url.hostname === "youtu.be") id = url.pathname.slice(1);
  else if (
    ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)
  ) {
    id =
      url.pathname === "/watch" && url.searchParams.getAll("v").length === 1
        ? url.searchParams.get("v")!
        : /^\/(?:shorts|live|embed)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const thumbnail = (id: string) =>
  `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const safeLink = (value?: string | null) =>
  value && webUrl(value) ? value : null;
const managedCover = /^\/api\/lessons\/covers\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isLessonCover = (value?: string | null): value is string =>
  typeof value === "string" && managedCover.test(value);
export const coverUrl = (value?: string | null) =>
  isLessonCover(value) ? value : safeLink(value);

const url = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => !v || !!safeLink(v))
  .nullish()
  .transform((v) => v || null);
export const authorLinks = z.object({
  shortBio: z.string().trim().max(5000).nullish(),
  donationLink: url,
  websiteUrl: url,
  facebookUrl: url,
  instagramUrl: url,
  youtubeUrl: url,
  telegramUrl: url,
});
export const authorInput = authorLinks
  .extend({
    displayName: z.string().trim().min(1).max(150),
    photoUrl: url,
    isActive: z.boolean(),
    id: z.string().uuid().optional(),
    slug: z
      .string()
      .trim()
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    userId: z.string().min(1).max(200).nullish(),
  })
  .strict();
export const videoInput = z
  .object({
    id: z.string().uuid().optional(),
    authorProfileId: z.string().uuid(),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).nullish(),
    category: z.string().trim().max(255).nullish(),
    link: z
      .string()
      .trim()
      .max(2048)
      .refine((v) => !!youtubeId(v)),
    isPublished: z.boolean(),
  })
  .strict();
