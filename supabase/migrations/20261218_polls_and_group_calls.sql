-- ============================================================================
-- 1. Forward qilingan so'rovnomalar (Polls) uchun RLS siyosatlari
--    Boshqa guruh/kanal/chatga forward qilingan so'rovnomada ham hamma ovoz bera olishi uchun
-- ============================================================================

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "polls_select_policy" ON public.polls;
DROP POLICY IF EXISTS "Users can view polls in their groups" ON public.polls;
CREATE POLICY "polls_select_forwarded_and_member"
ON public.polls
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.messages m
    JOIN public.groups g ON g.id = m.group_id
    WHERE m.id = polls.message_id
      AND (
        g.is_public = true
        OR EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = g.id AND gm.user_id = auth.uid()
        )
      )
  )
  OR EXISTS (
    SELECT 1
    FROM public.messages fm
    JOIN public.groups fg ON fg.id = fm.group_id
    WHERE fm.forwarded_message_id = polls.message_id
      AND (
        fg.is_public = true
        OR EXISTS (
          SELECT 1 FROM public.group_members fgm
          WHERE fgm.group_id = fg.id AND fgm.user_id = auth.uid()
        )
      )
  )
);

DROP POLICY IF EXISTS "poll_options_select_policy" ON public.poll_options;
DROP POLICY IF EXISTS "Users can view poll options" ON public.poll_options;
CREATE POLICY "poll_options_select_forwarded_and_member"
ON public.poll_options
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.polls p WHERE p.id = poll_options.poll_id
  )
);

DROP POLICY IF EXISTS "poll_votes_select_policy" ON public.poll_votes;
DROP POLICY IF EXISTS "Users can view poll votes" ON public.poll_votes;
CREATE POLICY "poll_votes_select_forwarded_and_member"
ON public.poll_votes
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.polls p WHERE p.id = poll_votes.poll_id
  )
);

DROP POLICY IF EXISTS "poll_votes_insert_policy" ON public.poll_votes;
DROP POLICY IF EXISTS "Users can vote in polls" ON public.poll_votes;
CREATE POLICY "poll_votes_insert_forwarded_and_member"
ON public.poll_votes
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = poll_votes.poll_id
      AND p.closed_at IS NULL
  )
);

DROP POLICY IF EXISTS "poll_votes_delete_policy" ON public.poll_votes;
DROP POLICY IF EXISTS "Users can remove their poll votes" ON public.poll_votes;
CREATE POLICY "poll_votes_delete_own"
ON public.poll_votes
FOR DELETE
TO authenticated
USING (auth.uid() = user_id);


-- ============================================================================
-- 2. Guruh ovozli va video chatlari (GetStream) — faqat guruh a'zolari uchun
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.group_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  stream_call_id text NOT NULL,
  started_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_video boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

-- Har bir guruhda bir vaqtda faqat bitta aktiv chat bo'lishi uchun
CREATE UNIQUE INDEX IF NOT EXISTS idx_group_calls_one_active
  ON public.group_calls(group_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_group_calls_group_status
  ON public.group_calls(group_id, status);

ALTER TABLE public.group_calls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group_calls_member_select" ON public.group_calls;
CREATE POLICY "group_calls_member_select"
ON public.group_calls
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = group_calls.group_id
      AND gm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "group_calls_member_insert" ON public.group_calls;
CREATE POLICY "group_calls_member_insert"
ON public.group_calls
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = started_by
  AND EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = group_calls.group_id
      AND gm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "group_calls_member_update" ON public.group_calls;
CREATE POLICY "group_calls_member_update"
ON public.group_calls
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = group_calls.group_id
      AND gm.user_id = auth.uid()
  )
);

-- Realtime yoqish
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'group_calls'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.group_calls;
  END IF;
END $$;
