-- Run once after 20261108180054. No grants, changes to roles or queue entries.
ALTER TABLE public.author_profiles ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS photo_url text;
--> statement-breakpoint
ALTER TABLE public.telegram_contacts ADD COLUMN IF NOT EXISTS video_notifications boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE public.videos ALTER COLUMN is_published SET DEFAULT false,
  ADD COLUMN IF NOT EXISTS youtube_id text,
  ADD COLUMN IF NOT EXISTS first_published_at timestamptz;
--> statement-breakpoint
-- Historical admin inserts could have status=draft AND is_published=true.
-- Suppress notifications for these ambiguous rows too, without making them public.
UPDATE public.videos SET first_published_at = created_at AT TIME ZONE 'UTC'
WHERE (is_published IS TRUE OR status='published') AND first_published_at IS NULL;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.videos'::regclass AND conname='videos_youtube_id_key') THEN
    ALTER TABLE public.videos ADD CONSTRAINT videos_youtube_id_key UNIQUE (youtube_id);
  END IF;
END $$;
--> statement-breakpoint
-- Immutable event key, retained even if the video is deleted. Delivery must recheck the live video.
ALTER TABLE public.telegram_broadcasts ADD COLUMN IF NOT EXISTS video_id uuid;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.telegram_broadcasts'::regclass AND conname='telegram_broadcasts_video_id_key') THEN
    ALTER TABLE public.telegram_broadcasts ADD CONSTRAINT telegram_broadcasts_video_id_key UNIQUE (video_id);
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.author_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.telegram_contacts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.telegram_broadcasts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.telegram_broadcast_deliveries ENABLE ROW LEVEL SECURITY;
