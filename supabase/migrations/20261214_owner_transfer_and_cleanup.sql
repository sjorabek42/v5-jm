-- ============================================================================
-- Guruh / Kanal egasi chiqib ketganda avtomatik ega o'tkazish yoki o'chirish
-- va 0 ta a'zo qolganda guruh/kanalni avtomatik o'chirish triggeri
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_group_member_leave()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_type text;
  v_remaining_count int;
  v_next_owner_id uuid;
BEGIN
  SELECT type INTO v_group_type FROM public.groups WHERE id = OLD.group_id;
  IF NOT FOUND THEN
    RETURN OLD;
  END IF;

  SELECT count(*) INTO v_remaining_count
  FROM public.group_members
  WHERE group_id = OLD.group_id
    AND coalesce(status, 'active') NOT IN ('left', 'kicked');

  -- Agar birorta ham a'zo qolmagan bo'lsa, guruh/kanalni o'chirish
  IF v_remaining_count = 0 THEN
    DELETE FROM public.groups WHERE id = OLD.group_id;
    RETURN OLD;
  END IF;

  -- Agar chiqib ketgan odam 'owner' bo'lsa
  IF OLD.role = 'owner' THEN
    -- 1. Eng oldin kirgan adminni qidirish
    SELECT id INTO v_next_owner_id
    FROM public.group_members
    WHERE group_id = OLD.group_id
      AND role = 'admin'
      AND coalesce(status, 'active') NOT IN ('left', 'kicked')
    ORDER BY id ASC
    LIMIT 1;

    IF v_next_owner_id IS NOT NULL THEN
      UPDATE public.group_members SET role = 'owner' WHERE id = v_next_owner_id;
    ELSIF v_group_type = 'channel' THEN
      -- Kanalda admin bo'lmasa, oddiy obunachiga ega berilmaydi -> kanal o'chiriladi
      DELETE FROM public.groups WHERE id = OLD.group_id;
    ELSE
      -- Guruhda admin bo'lmasa, eng oldin kirgan a'zo ega bo'ladi
      SELECT id INTO v_next_owner_id
      FROM public.group_members
      WHERE group_id = OLD.group_id
        AND coalesce(status, 'active') NOT IN ('left', 'kicked')
      ORDER BY id ASC
      LIMIT 1;

      IF v_next_owner_id IS NOT NULL THEN
        UPDATE public.group_members SET role = 'owner' WHERE id = v_next_owner_id;
      END IF;
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_group_member_leave ON public.group_members;
CREATE TRIGGER trg_group_member_leave
AFTER DELETE ON public.group_members
FOR EACH ROW
EXECUTE FUNCTION public.handle_group_member_leave();
