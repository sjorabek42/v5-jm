-- ============================================================================
-- Guruh va kanallar uchun a'zo kirish/chiqish tizim xabarlari (yagona manba)
-- 1. Kanallarda (type = 'channel') hech qanday qo'shildi/chiqdi xabari yozilmaydi.
-- 2. Guruhlarda:
--    - O'zi qo'shilsa: "<Ism> guruhga qo'shildi"
--    - Kimdir qo'shsa: "<Qo'shuvchi> <A'zo>ni guruhga qo'shdi"
--    - O'zi chiqib ketsa: "<Ism> guruhdan chiqib ketdi"
--    - Kimdir chiqarib yuborsa: "<Admin> <A'zo>ni guruhdan chiqarib yubordi"
-- ============================================================================

-- 1) group_members jadvalidagi eski/begona tizim xabari triggerlarini tozalash
-- (faqat trg_group_member_leave va ichki PostgreSQL triggerlari saqlab qolinadi)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tgname
    FROM pg_trigger
    WHERE tgrelid = 'public.group_members'::regclass
      AND NOT tgisinternal
      AND tgname <> 'trg_group_member_leave'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.group_members;', r.tgname);
  END LOOP;
END $$;

-- 2) Yangi yagona trigger funksiyasi
CREATE OR REPLACE FUNCTION public.handle_group_member_system_messages()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id UUID;
  v_target_user_id UUID;
  v_actor_id UUID;
  v_group_type TEXT;
  v_target_name TEXT;
  v_actor_name TEXT;
  v_content TEXT;
BEGIN
  v_group_id := CASE WHEN TG_OP = 'INSERT' THEN NEW.group_id ELSE OLD.group_id END;
  v_target_user_id := CASE WHEN TG_OP = 'INSERT' THEN NEW.user_id ELSE OLD.user_id END;
  v_actor_id := auth.uid();

  SELECT type
  INTO v_group_type
  FROM public.groups
  WHERE id = v_group_id;

  -- Guruh topilmasa yoki kanal / shaxsiy chat / AI bo'lsa tizim xabari yozilmaydi
  IF v_group_type IS NULL OR v_group_type IN ('channel', 'private', 'direct', 'joraai') THEN
    RETURN NULL;
  END IF;

  -- Agar guruhda boshqa a'zo qolmagan bo'lsa (guruh o'chirilayotgan holat), xabar yozmaymiz
  IF TG_OP = 'DELETE' AND NOT EXISTS (
    SELECT 1 FROM public.group_members WHERE group_id = v_group_id
  ) THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
    NULLIF(username, ''),
    'Foydalanuvchi'
  )
  INTO v_target_name
  FROM public.profiles
  WHERE id = v_target_user_id;

  v_target_name := COALESCE(v_target_name, 'Foydalanuvchi');

  IF v_actor_id IS NOT NULL AND v_actor_id <> v_target_user_id THEN
    SELECT COALESCE(
      NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
      NULLIF(username, ''),
      'Foydalanuvchi'
    )
    INTO v_actor_name
    FROM public.profiles
    WHERE id = v_actor_id;

    v_actor_name := COALESCE(v_actor_name, 'Foydalanuvchi');
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_actor_id IS NULL OR v_actor_id = v_target_user_id THEN
      v_content := v_target_name || ' guruhga qo''shildi';
    ELSE
      v_content := v_actor_name || ' ' || v_target_name || 'ni guruhga qo''shdi';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF v_actor_id IS NULL OR v_actor_id = v_target_user_id THEN
      v_content := v_target_name || ' guruhdan chiqib ketdi';
    ELSE
      v_content := v_actor_name || ' ' || v_target_name || 'ni guruhdan chiqarib yubordi';
    END IF;
  ELSE
    RETURN NULL;
  END IF;

  BEGIN
    INSERT INTO public.messages (group_id, user_id, sender_id, content, type, message_type)
    VALUES (
      v_group_id,
      COALESCE(v_actor_id, v_target_user_id),
      COALESCE(v_actor_id, v_target_user_id),
      v_content,
      'system',
      'system'
    );
  EXCEPTION WHEN foreign_key_violation THEN
    -- Guruh parallel o'chirilgan bo'lsa xatolik chiqarmaymiz
    RETURN NULL;
  END;

  RETURN NULL;
END;
$$;

-- 3) Trigger yaratish
CREATE TRIGGER trg_group_member_system_messages
AFTER INSERT OR DELETE ON public.group_members
FOR EACH ROW
EXECUTE FUNCTION public.handle_group_member_system_messages();
