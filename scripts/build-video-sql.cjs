// Deterministic artifacts only. The operator runs manual SQL separately.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { history } = require("./build-telegram-media-sql.cjs");
const root = path.resolve(__dirname, ".."),
  tag = "20261217182911_video_publication_consent";
function build() {
  const { ready, complete, last, index } = history(tag);
  assert.equal(index, 17);
  const migration = fs.readFileSync(
    path.join(root, "drizzle", tag + ".sql"),
    "utf8",
  );
  assert.equal(
    migration,
    fs.readFileSync(
      path.join(root, "supabase/migrations", tag + ".sql"),
      "utf8",
    ),
  );
  const precheck = `BEGIN TRANSACTION READ ONLY;
SELECT (${ready}) AS ledger_ready, (${complete}) AS already_applied;
SELECT c.relname,c.relrowsecurity, count(p.oid) AS policies FROM pg_class c
LEFT JOIN pg_policy p ON p.polrelid=c.oid WHERE c.relnamespace='public'::regnamespace
AND c.relname IN ('users','author_profiles','videos','telegram_contacts','telegram_broadcasts','telegram_broadcast_deliveries')
GROUP BY c.relname,c.relrowsecurity;
SELECT status,is_published,count(*) FROM public.videos GROUP BY status,is_published;
SELECT count(*) AS ambiguous FROM public.videos WHERE (status='published') IS DISTINCT FROM (is_published IS TRUE);
COMMIT;
`;
  const manual = `-- Only for the verified Drizzle ledgers through 20261108180054. Back up before use.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(7811397441042027::bigint);
LOCK TABLE drizzle.__drizzle_migrations IN EXCLUSIVE MODE;
DO $history$ BEGIN
  IF NOT (${ready} OR ${complete}) THEN RAISE EXCEPTION 'Unknown migration history'; END IF;
  IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN
    ('users','author_profiles','videos','telegram_contacts','telegram_broadcasts','telegram_broadcast_deliveries'))
    THEN RAISE EXCEPTION 'Review existing RLS policies before adding fields'; END IF;
END $history$;
${migration}
DO $verify$ BEGIN
 IF EXISTS (SELECT FROM public.videos WHERE (is_published IS TRUE OR status='published') AND first_published_at IS NULL)
 OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN
 ('users','author_profiles','videos','telegram_contacts','telegram_broadcasts','telegram_broadcast_deliveries') AND NOT relrowsecurity)
 THEN RAISE EXCEPTION 'Video publication checks failed'; END IF;
END $verify$;
INSERT INTO drizzle.__drizzle_migrations(hash,created_at)
SELECT '${last.hash}',${last.folderMillis} WHERE (${ready});
DO $post$ BEGIN IF NOT (${complete}) THEN RAISE EXCEPTION 'Unexpected final ledger'; END IF; END $post$;
COMMIT;
`;
  return { precheck, manual };
}
module.exports = { build };
if (require.main === module) {
  const dir = path.join(root, "docs/video-onboarding-2026-12-17");
  fs.mkdirSync(dir, { recursive: true });
  const { precheck, manual } = build();
  fs.writeFileSync(dir + "/MANUAL_SQL.sql", manual);
  fs.writeFileSync(dir + "/READ_ONLY_PRECHECK.sql", precheck);
}
