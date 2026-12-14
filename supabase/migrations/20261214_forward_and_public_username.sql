-- ============================================================================
-- 1. Xabarlarni uzatish (Forwarding) ustunlari — fayllarni dublikat qilmasdan
-- ============================================================================
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS forwarded_from_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_from_group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_from_name text,
  ADD COLUMN IF NOT EXISTS forwarded_from_type text,
  ADD COLUMN IF NOT EXISTS forwarded_message_id uuid;

CREATE INDEX IF NOT EXISTS idx_messages_forwarded_message_id
  ON public.messages(forwarded_message_id);

-- ============================================================================
-- 2. Guruh va Kanallarda xabar uzatish ruxsati (allow_forwarding)
-- ============================================================================
ALTER TABLE public.groups
  ADD COLUMN IF NOT EXISTS allow_forwarding boolean NOT NULL DEFAULT true;

-- ============================================================================
-- 3. /username orqali profil yoki guruh/kanalni ochish (login qilmaganlar uchun ham)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.lookup_public_username(p_username text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := lower(trim(regexp_replace(coalesce(p_username, ''), '^@', '')));
  v_user record;
  v_group record;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  SELECT id, username, first_name, last_name, avatar_url, bio
  INTO v_user
  FROM public.profiles
  WHERE lower(username) = v_clean
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'entity_type', 'user',
      'id', v_user.id,
      'username', v_user.username,
      'first_name', v_user.first_name,
      'last_name', v_user.last_name,
      'avatar_url', v_user.avatar_url,
      'bio', v_user.bio
    );
  END IF;

  SELECT id, username, name, description, avatar_url, type, is_public
  INTO v_group
  FROM public.groups
  WHERE lower(username) = v_clean
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'entity_type', 'group',
      'id', v_group.id,
      'username', v_group.username,
      'name', v_group.name,
      'description', v_group.description,
      'avatar_url', v_group.avatar_url,
      'type', v_group.type,
      'is_public', v_group.is_public
    );
  END IF;

  RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_public_username(text) TO anon, authenticated;
