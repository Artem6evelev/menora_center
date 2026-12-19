-- Append only. Do not infer speakers from names, email or the operator.
-- Reject concurrent writes while moving legacy foreign keys and their data.
LOCK TABLE public.author_profiles, public.videos IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $guard$
DECLARE
  item record;
  old_name text;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('public.author_profiles'::regclass, 'user_id'),
    ('public.videos'::regclass, 'author_id')
  ) AS cols(tbl, col)
  LOOP
    -- Accommodate equivalent FK names in the adopted schema. Fail on drift.
    SELECT c.conname INTO STRICT old_name FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname=item.col
      WHERE c.conrelid=item.tbl AND c.contype='f' AND c.conkey=ARRAY[a.attnum]
      AND c.confrelid='public.users'::regclass
      AND c.confkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid='public.users'::regclass AND attname='id')];
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',item.tbl,old_name);
  END LOOP;
END $guard$;
--> statement-breakpoint
ALTER TABLE public.author_profiles
  ALTER COLUMN user_id DROP NOT NULL,
  ADD CONSTRAINT author_profiles_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.videos
  ADD COLUMN author_profile_id uuid,
  ADD CONSTRAINT videos_author_profile_id_author_profiles_id_fk FOREIGN KEY (author_profile_id) REFERENCES public.author_profiles(id) ON DELETE RESTRICT,
  ADD CONSTRAINT videos_author_id_users_id_fk FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT videos_youtube_id_format CHECK (youtube_id IS NULL OR youtube_id ~ '^[A-Za-z0-9_-]{11}$');
--> statement-breakpoint
WITH matches AS (
  SELECT user_id, min(id::text)::uuid AS id FROM public.author_profiles
  WHERE user_id IS NOT NULL GROUP BY user_id HAVING count(*)=1
)
UPDATE public.videos AS v SET author_profile_id=m.id
FROM matches m WHERE v.author_id=m.user_id AND v.author_profile_id IS NULL;
--> statement-breakpoint
-- Only exact, unambiguous canonical links. The application also compares
-- validated legacy URLs without an ID before writing new or edited videos.
WITH extracted AS (
  SELECT id, coalesce(youtube_id,
    substring(link FROM '^https://(?:(?:www\.|m\.)?youtube\.com/(?:watch\?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})$')
  ) AS key FROM public.videos
), distinct_keys AS (
  SELECT key, min(id::text)::uuid AS id FROM extracted WHERE key IS NOT NULL
  GROUP BY key HAVING count(*)=1
)
UPDATE public.videos AS v SET youtube_id=d.key
FROM distinct_keys d WHERE v.id=d.id AND v.youtube_id IS NULL;
--> statement-breakpoint
CREATE INDEX videos_author_profile_idx ON public.videos (author_profile_id);
--> statement-breakpoint
CREATE TABLE public.author_slug_aliases (
  slug text PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.author_profiles(id) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE public.author_slug_aliases ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE INDEX author_slug_aliases_profile_idx ON public.author_slug_aliases (profile_id);
--> statement-breakpoint
-- RLS does not cover TRUNCATE. Do not inherit permissive project defaults.
REVOKE ALL ON TABLE public.author_slug_aliases FROM PUBLIC;
--> statement-breakpoint
DO $aliases$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.author_slug_aliases FROM %I',r);
    END IF;
  END LOOP;
END $aliases$;
