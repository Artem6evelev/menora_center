// Generate local operator files only. This script never connects to any database.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { history } = require("./build-telegram-media-sql.cjs");
const root = path.resolve(__dirname, "..");
const tag = "20261217203000_independent_lecturers";
const tables =
  "'author_profiles','videos','users','news','telegram_broadcasts','telegram_broadcast_deliveries'";
function build() {
  const { ready, complete, last, index } = history(tag);
  assert.equal(index, 18);
  const ddl = fs.readFileSync(path.join(root, "drizzle", tag + ".sql"), "utf8");
  assert.equal(
    ddl,
    fs.readFileSync(
      path.join(root, "supabase/migrations", tag + ".sql"),
      "utf8",
    ),
  );
  const preservation = `select jsonb_object_agg(relname,jsonb_build_object(
    'rls',relrowsecurity,'acl',relacl::text
    )) from pg_class where relnamespace='public'::regnamespace and relname in (${tables})`;
  const counts = `select jsonb_build_object(
    'authors',(select count(*) from public.author_profiles),
    'lessons',(select count(*) from public.videos),
    'campaigns',(select count(*) from public.telegram_broadcasts),
    'deliveries',(select count(*) from public.telegram_broadcast_deliveries))`;
  const precheck = `-- Run after the publication+consent migration. Aggregate counts only.
BEGIN TRANSACTION READ ONLY;
SELECT (${ready}) AS ready, (${complete}) AS already_applied;
SELECT (${preservation}) AS permissions, (${counts}) AS rows;
SELECT tablename, count(*) AS policies FROM pg_policies WHERE schemaname='public'
  AND tablename IN (${tables},'author_slug_aliases') GROUP BY tablename;
SELECT count(*) FILTER (WHERE author_id IS NULL) AS without_account,
       count(*) FILTER (WHERE author_id IS NOT NULL AND
       (SELECT count(*) FROM public.author_profiles p WHERE p.user_id=v.author_id)<>1) AS unmatched_or_ambiguous,
       count(*) FILTER (WHERE (status='published') IS DISTINCT FROM (is_published IS TRUE)) AS ambiguous_publication,
       count(*) FILTER (WHERE youtube_id IS NOT NULL AND youtube_id !~ '^[A-Za-z0-9_-]{11}$') AS malformed_ids,
       count(*) FILTER (WHERE youtube_id IS NULL) AS unchecked_links
FROM public.videos v;
SELECT count(*) AS duplicate_owner_groups FROM (
  SELECT user_id FROM public.author_profiles WHERE user_id IS NOT NULL GROUP BY user_id HAVING count(*)>1
) t;
COMMIT;
`;
  const manual = `-- After reviewing the read-only checks and backing up. No implicit release.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(7811397441042027::bigint);
LOCK TABLE drizzle.__drizzle_migrations IN EXCLUSIVE MODE;
DO $checks$ BEGIN
  IF NOT (${ready} OR ${complete}) THEN RAISE EXCEPTION 'Unknown migration history'; END IF;
  IF EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename IN
    ('videos','author_profiles','author_slug_aliases')) THEN RAISE EXCEPTION 'Review existing RLS policies'; END IF;
  IF EXISTS (SELECT FROM public.author_profiles WHERE user_id IS NOT NULL GROUP BY user_id HAVING count(*)>1)
    THEN RAISE EXCEPTION 'Resolve ambiguous profile owners first'; END IF;
END $checks$;
LOCK TABLE public.author_profiles, public.videos, public.telegram_broadcasts, public.telegram_broadcast_deliveries IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE lecturer_before ON COMMIT DROP AS SELECT (${preservation}) AS permissions, (${counts}) AS row_counts;
DO $apply$ BEGIN IF NOT (${complete}) THEN
  ${ddl}
  INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('${last.hash}',${last.folderMillis});
END IF; END $apply$;
DO $verify$ BEGIN
  IF NOT (${complete}) OR NOT EXISTS (SELECT 1 FROM pg_class WHERE relname='author_slug_aliases' AND relnamespace='public'::regnamespace AND relrowsecurity)
    OR EXISTS (SELECT 1 FROM pg_class WHERE relname IN ('videos','author_profiles') AND relnamespace='public'::regnamespace AND NOT relrowsecurity)
    OR (SELECT count(*) FROM pg_constraint WHERE conrelid IN ('public.videos'::regclass,'public.author_profiles'::regclass)
      AND conname IN ('author_profiles_user_id_users_id_fk','videos_author_profile_id_author_profiles_id_fk','videos_author_id_users_id_fk')
      AND confdeltype='r' AND convalidated)<>3
    OR EXISTS (SELECT FROM pg_roles r WHERE r.rolname IN ('anon','authenticated') AND
        has_table_privilege(r.oid,'public.author_slug_aliases','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
    OR EXISTS (SELECT FROM public.videos v JOIN public.author_profiles p ON v.author_profile_id=p.id
        WHERE v.author_id IS DISTINCT FROM p.user_id)
  THEN RAISE EXCEPTION 'Lecturer integrity checks failed'; END IF;
  IF (SELECT permissions FROM lecturer_before) IS DISTINCT FROM (${preservation})
    OR (SELECT row_counts FROM lecturer_before) IS DISTINCT FROM (${counts})
  THEN RAISE EXCEPTION 'Permissions or row counts changed'; END IF;
END $verify$;
COMMIT;
`;
  return { precheck, manual };
}
module.exports = { build };
if (require.main === module) {
  const dir = path.join(root, "docs/independent-lecturers-2026-12-17");
  fs.mkdirSync(dir, { recursive: true });
  const { precheck, manual } = build();
  fs.writeFileSync(path.join(dir, "READ_ONLY_PRECHECK.sql"), precheck);
  fs.writeFileSync(path.join(dir, "MANUAL_SQL.sql"), manual);
}
