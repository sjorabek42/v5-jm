import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  lazy,
  Suspense,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Image,
  FileText,
  Link2,
  Mic,
  Users,
  Settings,
  Edit3,
  Loader2,
  Camera,
  AtSign,
  CheckCircle2,
  XCircle,
  Globe,
  Lock,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectIsAdmin, selectIsOwner } from '../../redux/authSlice';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { useTranslation } from '../../i18n';

const MediaTab = lazy(() => import('./media_gallery/MediaTab'));
const FilesTab = lazy(() => import('./media_gallery/FilesTab'));
const LinksTab = lazy(() => import('./media_gallery/LinksTab'));
const VoiceTab = lazy(() => import('./media_gallery/VoiceTab'));
const MembersList = lazy(() => import('./MembersList'));
const GroupSettings = lazy(() => import('./GroupSettings'));

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (ChatInput.jsx bilan bir xil optik tizim)
// ===========================================================================

const SIDEBAR_PILL_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const SIDEBAR_CIRCLE_CONFIG = {
  glassThickness: 54,
  bezelWidth: 18,
  ior: 1.6,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

const SIDEBAR_CARD_CONFIG = {
  glassThickness: 66,
  bezelWidth: 20,
  ior: 1.56,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

const TABS = [
  { id: 'members', labelKey: 'group.members', Icon: Users },
  { id: 'media', labelKey: 'group.media', Icon: Image },
  { id: 'files', labelKey: 'group.files', Icon: FileText },
  { id: 'links', labelKey: 'group.links', Icon: Link2 },
  { id: 'voice', labelKey: 'group.voice', Icon: Mic },
  { id: 'settings', labelKey: 'group.settings', Icon: Settings },
];

const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/;

const TABS_SCROLL_STYLE = {
  overflowX: 'auto',
  overflowY: 'hidden',
  touchAction: 'pan-x pan-y',
  WebkitOverflowScrolling: 'touch',
  overscrollBehaviorX: 'contain',
  scrollbarWidth: 'none',
  msOverflowStyle: 'none',
};

const resolveGroupAvatarUrl = (group) => {
  const raw = (
    group?.avatar_url ||
    group?.avatar ||
    group?.photo_url ||
    group?.image_url ||
    ''
  )
    .toString()
    .trim();

  if (!raw) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(raw)) return raw;

  try {
    const { data } = supabase.storage.from('media').getPublicUrl(raw);
    return data?.publicUrl || raw;
  } catch {
    return raw;
  }
};

// ===========================================================================
// HAQIQIY LIQUID CAPSULE WRAPPER (applyLiquidGlass + pointer glow)
// ===========================================================================

const LiquidCapsule = ({
  as: Component = 'div',
  config = SIDEBAR_PILL_CONFIG,
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, config);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, [config]);

  const handlePointerEnter = useCallback(
    (e) => {
      onPointerEnter?.(e);
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      rectRef.current = {
        left: rect.left,
        top: rect.top,
        scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
        scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
      };
    },
    [onPointerEnter]
  );

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
      ptRef.current = { x: e.clientX, y: e.clientY };
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const pt = ptRef.current;
          const glow = glowRef.current;
          if (!pt || !glow) return;
          const { left, top, scaleX, scaleY } = rectRef.current;
          const lx = (pt.x - left) * scaleX;
          const ly = (pt.y - top) * scaleY;
          glow.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
          glow.style.opacity = '1';
        });
      }
    },
    [onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      onPointerLeave?.(e);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ptRef.current = null;
      if (glowRef.current) glowRef.current.style.opacity = '0';
    },
    [onPointerLeave]
  );

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

const TabFallback = () => (
  <div className="w-full py-12 flex items-center justify-center text-neutral-400 dark:text-white/40">
    <Loader2 size={22} className="animate-spin text-[var(--accent)]" />
  </div>
);

// ===========================================================================
// GROUP SIDEBAR
// ===========================================================================

const GroupSidebar = memo(
  ({ isOpen, onClose, group: initialGroup, members = [], onlineCount = 0 }) => {
    const { t } = useTranslation();
    const isAdmin = useSelector(selectIsAdmin);
    const isOwner = useSelector(selectIsOwner);
    const canEdit = useMemo(() => isAdmin || isOwner, [isAdmin, isOwner]);

    const fileInputRef = useRef(null);
    const contentScrollRef = useRef(null);
    const tabsScrollRef = useRef(null);
    const tabButtonRefs = useRef({});
    const usernameInputRef = useRef(null);
    const copyTimerRef = useRef(null);
    const prevGroupIdRef = useRef(initialGroup?.id);

    const [group, setGroup] = useState(initialGroup);
    const canDownload = useMemo(
      () => group?.allow_download_media,
      [group?.allow_download_media]
    );

    const isDirectChat = useMemo(
      () =>
        Boolean(
          group?.type === 'private' ||
            group?.type === 'dm' ||
            group?.type === 'private_chat' ||
            group?.is_direct
        ),
      [group?.type, group?.is_direct]
    );

    const [activeTab, setActiveTab] = useState('members');
    const [isEditing, setIsEditing] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const [form, setForm] = useState({
      name: '',
      description: '',
      username: '',
      is_public: false,
    });

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [avatarError, setAvatarError] = useState(false);
    const [copiedUsername, setCopiedUsername] = useState(false);
    const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

    const [usernameStatus, setUsernameStatus] = useState('idle');
    const [usernameMessage, setUsernameMessage] = useState('');

    useHistoryBackClose(isOpen && !isDirectChat, onClose);

    const avatarUrl = useMemo(() => resolveGroupAvatarUrl(group), [group]);

    // URL o'zgarganda yoki drawer qayta ochilganda xato holatini tozalash
    useEffect(() => {
      setAvatarError(false);
    }, [avatarUrl, isOpen]);

    useEffect(() => () => clearTimeout(copyTimerRef.current), []);

    useEffect(() => {
      if (!isOpen) {
        setIsEditing(false);
        setIsScrolled(false);
      }
    }, [isOpen]);

    // Guruh ma'lumotlarini sinxronlash (tahrirlash paytida formani buzmaydi)
    useEffect(() => {
      if (!initialGroup) return;
      setGroup(initialGroup);
      const groupChanged = prevGroupIdRef.current !== initialGroup.id;
      prevGroupIdRef.current = initialGroup.id;

      if (groupChanged || !isEditing) {
        const isPub = Boolean(
          initialGroup.is_public ||
            initialGroup.type === 'public' ||
            initialGroup.type === 'channel'
        );
        setForm({
          name: initialGroup.name || '',
          description: initialGroup.description || '',
          username: initialGroup.username || '',
          is_public: isPub,
        });
        setUsernameStatus('idle');
        setUsernameMessage('');
      }
      if (groupChanged) {
        setIsEditing(false);
      }
    }, [initialGroup, isEditing]);

    const handleContentScroll = useCallback((e) => {
      const next = e.currentTarget.scrollTop > 160;
      setIsScrolled((prev) => (prev === next ? prev : next));
    }, []);

    // =========================================================================
    // TABLARNI MOBILDA VA DESKTOPDA SILLIQ GORIZONTAL SCROLL QILISH
    // =========================================================================
    const updateScrollEdges = useCallback(() => {
      const el = tabsScrollRef.current;
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      const nextLeft = el.scrollLeft > 4;
      const nextRight = maxScroll > 4 && el.scrollLeft < maxScroll - 4;
      setScrollEdges((prev) =>
        prev.left === nextLeft && prev.right === nextRight
          ? prev
          : { left: nextLeft, right: nextRight }
      );
    }, []);

    const scrollTabIntoView = useCallback((tabId) => {
      const container = tabsScrollRef.current;
      const btn = tabButtonRefs.current[tabId];
      if (!container || !btn) return;
      const cRect = container.getBoundingClientRect();
      const bRect = btn.getBoundingClientRect();
      const delta = bRect.left - cRect.left - (cRect.width / 2 - bRect.width / 2);
      container.scrollTo({
        left: Math.max(0, container.scrollLeft + delta),
        behavior: 'smooth',
      });
    }, []);

    const scrollTabsBy = useCallback((dir) => {
      const el = tabsScrollRef.current;
      if (!el) return;
      triggerHaptic?.('light');
      el.scrollBy({
        left: dir * Math.max(140, Math.round(el.clientWidth * 0.65)),
        behavior: 'smooth',
      });
    }, []);

    useEffect(() => {
      if (!isOpen) return undefined;
      const el = tabsScrollRef.current;
      if (!el) return undefined;

      const handleWheel = (e) => {
        if (el.scrollWidth <= el.clientWidth) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          el.scrollLeft += e.deltaY;
        }
      };

      el.addEventListener('wheel', handleWheel, { passive: false });
      const ro = new ResizeObserver(updateScrollEdges);
      ro.observe(el);

      const rafId = requestAnimationFrame(() => {
        updateScrollEdges();
        scrollTabIntoView(activeTab);
      });
      const settleTimer = setTimeout(updateScrollEdges, 360);

      return () => {
        cancelAnimationFrame(rafId);
        clearTimeout(settleTimer);
        el.removeEventListener('wheel', handleWheel);
        ro.disconnect();
      };
    }, [isOpen, updateScrollEdges, scrollTabIntoView, activeTab]);

    const handleSelectTab = useCallback(
      (tabId) => {
        triggerHaptic?.('light');
        setActiveTab(tabId);
        scrollTabIntoView(tabId);
      },
      [scrollTabIntoView]
    );

    // =========================================================================
    // TAHRIRLASH VA USERNAME TEKSHIRISH
    // =========================================================================
    const handleStartEditing = useCallback(
      (focusField = 'name') => {
        triggerHaptic?.('light');
        const isPub = Boolean(
          group?.is_public || group?.type === 'public' || group?.type === 'channel'
        );
        setForm({
          name: group?.name || '',
          description: group?.description || '',
          username: group?.username || '',
          is_public: focusField === 'username' ? true : isPub,
        });
        setUsernameStatus('idle');
        setUsernameMessage('');
        setIsEditing(true);
        contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        if (focusField === 'username') {
          setTimeout(() => usernameInputRef.current?.focus(), 180);
        }
      },
      [group]
    );

    const handleCancelEditing = useCallback(() => {
      triggerHaptic?.('light');
      setIsEditing(false);
      const isPub = Boolean(
        group?.is_public || group?.type === 'public' || group?.type === 'channel'
      );
      setForm({
        name: group?.name || '',
        description: group?.description || '',
        username: group?.username || '',
        is_public: isPub,
      });
      setUsernameStatus('idle');
      setUsernameMessage('');
    }, [group]);

    useEffect(() => {
      if (!isEditing || !form.is_public) {
        setUsernameStatus('idle');
        setUsernameMessage('');
        return undefined;
      }

      const rawUsername = form.username.trim().replace(/^@+/, '');
      const currentUsername = (group?.username || '').trim();

      if (!rawUsername) {
        setUsernameStatus('idle');
        setUsernameMessage('');
        return undefined;
      }

      if (currentUsername && rawUsername.toLowerCase() === currentUsername.toLowerCase()) {
        setUsernameStatus('current');
        setUsernameMessage('Joriy username');
        return undefined;
      }

      if (!USERNAME_REGEX.test(rawUsername)) {
        setUsernameStatus('invalid');
        setUsernameMessage("5–32 belgi: harf bilan boshlanib, faqat a-z, 0-9, _ ishlatiladi");
        return undefined;
      }

      setUsernameStatus('checking');
      setUsernameMessage('Tekshirilmoqda...');

      let isCancelled = false;

      const timer = setTimeout(async () => {
        try {
          const [groupRes, profileRes] = await Promise.all([
            supabase
              .from('groups')
              .select('id')
              .ilike('username', rawUsername)
              .neq('id', group?.id)
              .maybeSingle(),
            supabase
              .from('profiles')
              .select('id')
              .ilike('username', rawUsername)
              .maybeSingle(),
          ]);

          if (isCancelled) return;
          if (groupRes.error) throw groupRes.error;
          if (profileRes.error) throw profileRes.error;

          if (groupRes.data || profileRes.data) {
            setUsernameStatus('taken');
            setUsernameMessage('Bu username band. Boshqa tanlang.');
          } else {
            setUsernameStatus('available');
            setUsernameMessage("Username bo'sh!");
          }
        } catch (err) {
          if (!isCancelled) {
            console.error('Username check error:', err);
            setUsernameStatus('idle');
            setUsernameMessage('');
          }
        }
      }, 400);

      return () => {
        isCancelled = true;
        clearTimeout(timer);
      };
    }, [form.username, form.is_public, isEditing, group?.id, group?.username]);

    const handleSave = useCallback(async () => {
      if (!group?.id) return;
      if (!form.name.trim()) {
        showToast('Guruh nomini kiriting', 'error');
        return;
      }

      const cleanUsername = form.username.trim().replace(/^@+/, '');

      if (form.is_public && cleanUsername) {
        if (!USERNAME_REGEX.test(cleanUsername)) {
          showToast("Username formati noto'g'ri", 'error');
          return;
        }
        if (usernameStatus === 'taken') {
          showToast('Ushbu username band, boshqa tanlang', 'error');
          return;
        }
        if (usernameStatus === 'invalid') {
          showToast('Username talablarga javob bermaydi', 'error');
          return;
        }
      }

      setIsSaving(true);
      try {
        const updateData = {
          name: form.name.trim(),
          description: form.description.trim(),
          is_public: form.is_public,
          username: form.is_public && cleanUsername ? cleanUsername : null,
        };

        const { error } = await supabase
          .from('groups')
          .update(updateData)
          .eq('id', group.id);

        if (error) throw error;

        setGroup((prev) => ({ ...prev, ...updateData }));
        setIsEditing(false);
        triggerHaptic?.('success');
        showToast("Guruh ma'lumotlari yangilandi", 'success');
      } catch (err) {
        showToast(err.message || 'Saqlashda xato yuz berdi', 'error');
      } finally {
        setIsSaving(false);
      }
    }, [group?.id, form, usernameStatus]);

    const handleCopyUsername = useCallback(() => {
      if (!group?.username) return;
      navigator.clipboard
        ?.writeText(`@${group.username}`)
        .then(() => {
          setCopiedUsername(true);
          triggerHaptic?.('light');
          showToast('Username nusxalandi', 'success');
          clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => setCopiedUsername(false), 2000);
        })
        .catch(() => {
          showToast("Nusxalab bo'lmadi", 'error');
        });
    }, [group?.username]);

    const handleAvatarPick = useCallback(() => {
      triggerHaptic?.('light');
      fileInputRef.current?.click();
    }, []);

    const handleAvatarChange = useCallback(
      async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !group?.id) return;

        if (!file.type.startsWith('image/')) {
          showToast('Faqat rasm fayllarini tanlang', 'error');
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          showToast('Rasm 5 MB dan oshmasligi kerak', 'error');
          return;
        }

        setIsUploadingAvatar(true);
        try {
          const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
          const path = `group-avatars/${group.id}-${Date.now()}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('media')
            .upload(path, file, { upsert: true });
          if (uploadError) throw uploadError;

          const { data: urlData } = supabase.storage.from('media').getPublicUrl(path);
          const publicUrl = urlData?.publicUrl;

          const { error: updateError } = await supabase
            .from('groups')
            .update({ avatar_url: publicUrl })
            .eq('id', group.id);
          if (updateError) throw updateError;

          setAvatarError(false);
          setGroup((g) => ({ ...g, avatar_url: publicUrl }));
          triggerHaptic?.('success');
          showToast('Guruh rasmi yangilandi', 'success');
        } catch (err) {
          showToast(err.message || 'Rasm yuklashda xato', 'error');
        } finally {
          setIsUploadingAvatar(false);
        }
      },
      [group?.id]
    );

    const isPublicGroup = Boolean(
      group?.is_public || group?.type === 'public' || group?.type === 'channel'
    );

    const hasInfoCard = Boolean(group?.username || group?.description || canEdit);

    const renderActiveTab = useCallback(() => {
      if (!group?.id) return null;
      switch (activeTab) {
        case 'members':
          return <MembersList members={members} group={group} />;
        case 'media':
          return <MediaTab canDownload={canDownload} groupId={group.id} />;
        case 'files':
          return <FilesTab canDownload={canDownload} groupId={group.id} />;
        case 'links':
          return <LinksTab groupId={group.id} />;
        case 'voice':
          return <VoiceTab groupId={group.id} />;
        case 'settings':
          return <GroupSettings members={members} group={group} />;
        default:
          return null;
      }
    }, [activeTab, members, group, canDownload]);

    if (isDirectChat) return null;

    return createPortal(
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[1000] flex justify-end">
            <style>{`.lg-group-tabs-scroll::-webkit-scrollbar{display:none;}`}</style>

            {/* Yengil qoraytiruvchi fon */}
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="absolute inset-0 bg-black/32 dark:bg-black/52"
              onClick={onClose}
            />

            {/* Asosiy yon panel (blur/neumorphism qo'yilmagan, ichki LiquidCapsule'lar haqiqiy refraksiya beradi) */}
            <m.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 360, mass: 0.9 }}
              className="relative z-10 w-full sm:max-w-[420px] h-full flex flex-col overflow-hidden bg-[#f2f4fa] dark:bg-[#0b0d14] sm:rounded-l-[30px] sm:border-l border-black/[0.06] dark:border-white/[0.1] shadow-[-16px_0_48px_rgba(0,0,0,0.18)] select-none will-change-transform"
            >
              {/* Nozik ambient yorug'lik — Liquid glass chetlarida rang sinishi ko'rinishi uchun */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 opacity-[0.14] dark:opacity-[0.22]"
                style={{
                  background:
                    'radial-gradient(circle at 18% 42%, var(--accent, #0a84ff) 0%, transparent 52%), radial-gradient(circle at 86% 74%, #38bdf8 0%, transparent 48%)',
                }}
              />

              {/* SUZUVCHI LIQUID HEADER TUGMALARI (orqa fonda blur yo'q — rasm va kontentni to'g'ridan-to'g'ri refraksiya qiladi) */}
              <div
                className="absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-2 px-3.5 pointer-events-none"
                style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}
              >
                <LiquidCapsule
                  as={m.button}
                  type="button"
                  config={SIDEBAR_CIRCLE_CONFIG}
                  radius={999}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.9 }}
                  transition={springTransition}
                  onClick={isEditing ? handleCancelEditing : onClose}
                  aria-label="Orqaga"
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center border-0 outline-none cursor-pointer shrink-0 transition-colors ${
                    isScrolled
                      ? 'text-neutral-900 dark:text-white'
                      : 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                  }`}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <ChevronLeft size={21} strokeWidth={2.5} className="relative z-10 -ml-0.5" />
                </LiquidCapsule>

                {/* Scroll qilinganda suzib chiquvchi ixcham sarlavha pill */}
                <AnimatePresence>
                  {isScrolled && (
                    <m.div
                      initial={{ opacity: 0, y: -8, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.92 }}
                      transition={springTransition}
                      className="min-w-0 max-w-[64%]"
                    >
                      <LiquidCapsule
                        config={SIDEBAR_PILL_CONFIG}
                        radius={999}
                        className="relative px-4 h-10 rounded-full flex items-center justify-center"
                      >
                        <span className="relative z-10 text-[14.5px] font-semibold text-neutral-900 dark:text-white truncate">
                          {isEditing ? 'Tahrirlash' : group?.name || ''}
                        </span>
                      </LiquidCapsule>
                    </m.div>
                  )}
                </AnimatePresence>

                {canEdit ? (
                  <LiquidCapsule
                    as={m.button}
                    type="button"
                    config={SIDEBAR_CIRCLE_CONFIG}
                    radius={999}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.9 }}
                    transition={springTransition}
                    onClick={isEditing ? handleCancelEditing : () => handleStartEditing('name')}
                    aria-label={isEditing ? 'Bekor qilish' : 'Tahrirlash'}
                    title={isEditing ? 'Bekor qilish' : 'Tahrirlash'}
                    className={`relative w-10 h-10 rounded-full flex items-center justify-center border-0 outline-none cursor-pointer shrink-0 transition-colors ${
                      isScrolled
                        ? isEditing
                          ? 'text-neutral-900 dark:text-white'
                          : 'text-[var(--accent)]'
                        : 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                    }`}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                  >
                    <span className="relative z-10 flex items-center justify-center">
                      {isEditing ? (
                        <X size={18} strokeWidth={2.5} />
                      ) : (
                        <Edit3 size={17} strokeWidth={2.3} />
                      )}
                    </span>
                  </LiquidCapsule>
                ) : (
                  <div className="w-10 h-10 shrink-0" aria-hidden="true" />
                )}
              </div>

              {/* ASOSIY VERTIKAL SCROLL */}
              <div
                ref={contentScrollRef}
                onScroll={handleContentScroll}
                className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain"
                style={{ scrollbarWidth: 'thin' }}
              >
                {/* FULL-BLEED HERO RASM (rasm hech narsa bilan to'silmagan) */}
                <div
                  className="relative w-full shrink-0 overflow-hidden bg-gradient-to-br from-[var(--accent)] via-indigo-500 to-sky-500"
                  style={{ height: 'calc(env(safe-area-inset-top) + 258px)' }}
                >
                  {avatarUrl && !avatarError ? (
                    <img
                      key={avatarUrl}
                      src={avatarUrl}
                      alt={group?.name || 'Group'}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      draggable="false"
                      className="absolute inset-0 z-0 block w-full h-full object-cover object-center"
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    <div className="absolute inset-0 z-0 flex items-center justify-center text-white/90 text-7xl font-bold tracking-tight select-none">
                      {(isEditing ? form.name : group?.name || '?').charAt(0).toUpperCase()}
                    </div>
                  )}

                  {/* Faqat yuqori/pastki chekkalarda yengil kontrast — o'rtadagi rasm 100% tiniq */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[1]"
                    style={{
                      background:
                        'linear-gradient(to bottom, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 54%, rgba(0,0,0,0.62) 100%)',
                    }}
                  />

                  {canEdit && (
                    <>
                      <div className="absolute bottom-3.5 right-4 z-[3]">
                        <LiquidCapsule
                          as={m.button}
                          type="button"
                          config={SIDEBAR_CIRCLE_CONFIG}
                          radius={999}
                          whileHover={{ scale: 1.06 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springTransition}
                          onClick={handleAvatarPick}
                          disabled={isUploadingAvatar}
                          aria-label="Guruh rasmini o'zgartirish"
                          title="Rasmni o'zgartirish"
                          className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)] disabled:opacity-60"
                          style={{ WebkitTapHighlightColor: 'transparent' }}
                        >
                          <span className="relative z-10 flex items-center justify-center">
                            {isUploadingAvatar ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : (
                              <Camera size={18} strokeWidth={2.2} />
                            )}
                          </span>
                        </LiquidCapsule>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleAvatarChange}
                      />
                    </>
                  )}

                  {/* Guruh nomi va bitta toza statistika qatori */}
                  <div className="absolute bottom-3.5 left-4 right-[68px] z-[2] min-w-0">
                    <h2 className="text-[22px] font-bold text-white leading-tight truncate drop-shadow-[0_1px_8px_rgba(0,0,0,0.5)]">
                      {isEditing ? form.name || group?.name || 'Guruh nomi' : group?.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[12.5px] font-medium text-white/92 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                      <span>{members.length} a&apos;zo</span>
                      <span className="opacity-65">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" />
                        <span>{onlineCount} onlayn</span>
                      </span>
                      <span className="opacity-65">·</span>
                      <span className="inline-flex items-center gap-1 text-white/85">
                        {isPublicGroup ? <Globe size={11.5} /> : <Lock size={11.5} />}
                        <span>{isPublicGroup ? 'Ommaviy' : 'Xususiy'}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* IXCHAM LIQUID INFO / TAHRIRLASH KARTASI */}
                {(isEditing || hasInfoCard) && (
                  <div className="relative z-10 px-3 pt-3 pb-1">
                    <AnimatePresence mode="wait" initial={false}>
                      {isEditing ? (
                        <m.div
                          key="edit-card"
                          initial={{ opacity: 0, y: 8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.98 }}
                          transition={springTransition}
                        >
                          <LiquidCapsule
                            config={SIDEBAR_CARD_CONFIG}
                            radius={24}
                            className="relative w-full rounded-[24px] p-3.5"
                          >
                            <div className="relative z-10 space-y-3">
                              {/* Guruh nomi */}
                              <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-neutral-500 dark:text-white/50 px-1 mb-1">
                                  Guruh nomi
                                </label>
                                <input
                                  type="text"
                                  value={form.name}
                                  onChange={(e) =>
                                    setForm((f) => ({ ...f, name: e.target.value }))
                                  }
                                  placeholder="Guruh nomi..."
                                  className="w-full rounded-[14px] bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.12] focus:border-[var(--accent)] px-3 py-2 text-[14.5px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-white/35 outline-none transition-colors"
                                />
                              </div>

                              {/* Xususiy / Ommaviy */}
                              <div className="relative grid grid-cols-2 p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.1]">
                                {[
                                  { value: false, label: 'Xususiy', Icon: Lock },
                                  { value: true, label: 'Ommaviy', Icon: Globe },
                                ].map(({ value, label, Icon }) => {
                                  const active = form.is_public === value;
                                  return (
                                    <button
                                      key={label}
                                      type="button"
                                      onClick={() => {
                                        triggerHaptic?.('light');
                                        setForm((f) => ({ ...f, is_public: value }));
                                      }}
                                      className={`relative z-10 flex items-center justify-center gap-1.5 py-2 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer bg-transparent border-0 ${
                                        active
                                          ? value
                                            ? 'text-white'
                                            : 'text-neutral-900 dark:text-white'
                                          : 'text-neutral-500 dark:text-white/55'
                                      }`}
                                    >
                                      {active && (
                                        <m.span
                                          layoutId="groupVisibilityPill"
                                          transition={springTransition}
                                          className={`absolute inset-0 -z-10 rounded-full ${
                                            value
                                              ? 'bg-[var(--accent)]'
                                              : 'bg-white dark:bg-white/15 border border-black/[0.06] dark:border-white/[0.14]'
                                          }`}
                                        />
                                      )}
                                      <Icon size={13.5} strokeWidth={2.3} />
                                      <span>{label}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Username */}
                              <AnimatePresence initial={false}>
                                {form.is_public && (
                                  <m.div
                                    key="username-field"
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.18 }}
                                    className="overflow-hidden"
                                  >
                                    <label className="block text-[10.5px] font-bold uppercase tracking-wider text-neutral-500 dark:text-white/50 px-1 mb-1">
                                      Username
                                    </label>
                                    <div className="relative flex items-center">
                                      <AtSign
                                        size={15}
                                        className="absolute left-3 text-neutral-400 dark:text-white/45 pointer-events-none"
                                      />
                                      <input
                                        ref={usernameInputRef}
                                        type="text"
                                        autoCapitalize="none"
                                        autoCorrect="off"
                                        spellCheck={false}
                                        value={form.username}
                                        onChange={(e) =>
                                          setForm((f) => ({
                                            ...f,
                                            username: e.target.value
                                              .replace(/^@+/, '')
                                              .replace(/\s+/g, ''),
                                          }))
                                        }
                                        placeholder="guruh_nomi"
                                        className="w-full rounded-[14px] bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.12] focus:border-[var(--accent)] pl-8.5 pr-9 py-2 text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-white/35 outline-none transition-colors"
                                      />
                                      <div className="absolute right-3 flex items-center">
                                        {usernameStatus === 'checking' && (
                                          <Loader2
                                            size={15}
                                            className="animate-spin text-neutral-400"
                                          />
                                        )}
                                        {(usernameStatus === 'available' ||
                                          usernameStatus === 'current') && (
                                          <CheckCircle2 size={16} className="text-emerald-500" />
                                        )}
                                        {(usernameStatus === 'taken' ||
                                          usernameStatus === 'invalid') && (
                                          <XCircle size={16} className="text-rose-500" />
                                        )}
                                      </div>
                                    </div>
                                    {usernameMessage && (
                                      <p
                                        className={`text-[11.5px] font-medium mt-1 px-1 ${
                                          usernameStatus === 'available' ||
                                          usernameStatus === 'current'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : usernameStatus === 'taken' ||
                                                usernameStatus === 'invalid'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-neutral-500 dark:text-white/50'
                                        }`}
                                      >
                                        {usernameMessage}
                                      </p>
                                    )}
                                  </m.div>
                                )}
                              </AnimatePresence>

                              {/* Tavsif */}
                              <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-neutral-500 dark:text-white/50 px-1 mb-1">
                                  Tavsif
                                </label>
                                <textarea
                                  value={form.description}
                                  onChange={(e) =>
                                    setForm((f) => ({ ...f, description: e.target.value }))
                                  }
                                  rows={2}
                                  placeholder="Guruh haqida..."
                                  className="w-full rounded-[14px] bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.12] focus:border-[var(--accent)] px-3 py-2 text-[14px] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-white/35 outline-none resize-none leading-relaxed transition-colors"
                                />
                              </div>

                              {/* Saqlash / Bekor */}
                              <div className="flex items-center gap-2 pt-0.5">
                                <LiquidCapsule
                                  as={m.button}
                                  type="button"
                                  config={SIDEBAR_PILL_CONFIG}
                                  radius={999}
                                  whileTap={{ scale: 0.96 }}
                                  onClick={handleSave}
                                  disabled={
                                    isSaving ||
                                    usernameStatus === 'checking' ||
                                    usernameStatus === 'taken' ||
                                    usernameStatus === 'invalid'
                                  }
                                  className="lg-chat-accent relative flex-1 h-10 rounded-full flex items-center justify-center gap-1.5 text-white font-semibold text-[14px] border-0 outline-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  <span className="relative z-10 flex items-center gap-1.5">
                                    {isSaving ? (
                                      <Loader2 size={17} className="animate-spin" />
                                    ) : (
                                      <>
                                        <Check size={16} strokeWidth={2.6} />
                                        <span>Saqlash</span>
                                      </>
                                    )}
                                  </span>
                                </LiquidCapsule>

                                <m.button
                                  type="button"
                                  whileTap={{ scale: 0.95 }}
                                  onClick={handleCancelEditing}
                                  className="h-10 px-4 rounded-full bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.15] text-[13.5px] font-semibold text-neutral-800 dark:text-white border-0 outline-none cursor-pointer transition-colors"
                                >
                                  Bekor
                                </m.button>
                              </div>
                            </div>
                          </LiquidCapsule>
                        </m.div>
                      ) : (
                        <m.div
                          key="info-card"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                        >
                          <LiquidCapsule
                            config={SIDEBAR_CARD_CONFIG}
                            radius={22}
                            className="relative w-full rounded-[22px] px-3.5 py-2.5"
                          >
                            <div className="relative z-10 divide-y divide-black/[0.07] dark:divide-white/[0.09]">
                              {/* Username qatori */}
                              {(group?.username || canEdit) && (
                                <button
                                  type="button"
                                  onClick={
                                    group?.username
                                      ? handleCopyUsername
                                      : () => handleStartEditing('username')
                                  }
                                  className="w-full py-1.5 flex items-center justify-between gap-2 text-left bg-transparent border-0 outline-none cursor-pointer group"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <AtSign
                                      size={15}
                                      strokeWidth={2.4}
                                      className="text-[var(--accent)] shrink-0"
                                    />
                                    <span
                                      className={`text-[14px] font-semibold truncate ${
                                        group?.username
                                          ? 'text-neutral-900 dark:text-white'
                                          : 'text-[var(--accent)]'
                                      }`}
                                    >
                                      {group?.username ? group.username : "Username qo'shish"}
                                    </span>
                                  </span>

                                  {group?.username && (
                                    <span className="shrink-0 text-neutral-500 dark:text-white/55 group-hover:text-[var(--accent)] transition-colors">
                                      {copiedUsername ? (
                                        <Check size={15} className="text-emerald-500" />
                                      ) : (
                                        <Copy size={14} />
                                      )}
                                    </span>
                                  )}
                                </button>
                              )}

                              {/* Tavsif qatori */}
                              {group?.description ? (
                                <p
                                  className={`text-[13.5px] leading-relaxed text-neutral-800 dark:text-white/85 whitespace-pre-wrap break-words ${
                                    group?.username || canEdit ? 'pt-2 pb-1' : 'py-1'
                                  }`}
                                >
                                  {group.description}
                                </p>
                              ) : (
                                canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditing('name')}
                                    className={`w-full text-left text-[13px] text-neutral-500 dark:text-white/45 bg-transparent border-0 p-0 cursor-pointer ${
                                      group?.username || canEdit ? 'pt-2 pb-0.5' : 'py-1'
                                    }`}
                                  >
                                    Guruh tavsifini qo&apos;shish...
                                  </button>
                                )
                              )}
                            </div>
                          </LiquidCapsule>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* STICKY LIQUID TAB PILL (orqasida blur yo'q — kontent haqiqiy sinib o'tadi) */}
                <div
                  className="sticky z-20 px-3 py-2 pointer-events-none"
                  style={{ top: 'calc(env(safe-area-inset-top) + 56px)' }}
                >
                  <LiquidCapsule
                    config={SIDEBAR_PILL_CONFIG}
                    radius={999}
                    className="relative w-full rounded-full flex items-center overflow-hidden"
                  >
                    {/* Chap strelka (scroll mavjud bo'lsa) */}
                    <AnimatePresence>
                      {scrollEdges.left && (
                        <m.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="absolute inset-y-0 left-0 z-20 flex items-center pl-1 pr-3 rounded-l-full pointer-events-none"
                        >
                          <button
                            type="button"
                            onClick={() => scrollTabsBy(-1)}
                            aria-label="Oldingi tablar"
                            className="pointer-events-auto w-6 h-6 rounded-full bg-white/75 dark:bg-black/55 border border-black/10 dark:border-white/20 flex items-center justify-center text-neutral-900 dark:text-white cursor-pointer active:scale-90 transition-transform"
                          >
                            <ChevronLeft size={14} strokeWidth={2.6} />
                          </button>
                        </m.div>
                      )}
                    </AnimatePresence>

                    {/* Gorizontal scroll trek (ATAYLAB .no-scrollbar ishlatilmagan) */}
                    <m.div
                      ref={tabsScrollRef}
                      layoutScroll
                      onScroll={updateScrollEdges}
                      style={TABS_SCROLL_STYLE}
                      role="tablist"
                      aria-label="Guruh bo'limlari"
                      className="lg-group-tabs-scroll relative z-10 flex-1 w-full min-w-0 flex items-center gap-0.5 px-1.5 py-1.5"
                    >
                      {TABS.map(({ id, Icon, labelKey }) => {
                        const isActive = activeTab === id;
                        return (
                          <button
                            key={id}
                            ref={(node) => {
                              if (node) tabButtonRefs.current[id] = node;
                            }}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => handleSelectTab(id)}
                            className={`relative shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer bg-transparent border-0 outline-none ${
                              isActive
                                ? 'text-[var(--accent)]'
                                : 'text-neutral-700 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white'
                            }`}
                            style={{ WebkitTapHighlightColor: 'transparent' }}
                          >
                            {isActive && (
                              <m.span
                                layoutId="groupSidebarActiveTab"
                                transition={springTransition}
                                aria-hidden="true"
                                className="absolute inset-0 -z-10 rounded-full border"
                                style={{
                                  background:
                                    'color-mix(in srgb, var(--accent, #0a84ff) 16%, transparent)',
                                  borderColor:
                                    'color-mix(in srgb, var(--accent, #0a84ff) 32%, transparent)',
                                }}
                              />
                            )}
                            <Icon size={15} strokeWidth={isActive ? 2.4 : 2.1} />
                            <span>{t(labelKey)}</span>
                          </button>
                        );
                      })}
                    </m.div>

                    {/* O'ng strelka (Settings kabi chekkadagi tablar ko'rinmaganda) */}
                    <AnimatePresence>
                      {scrollEdges.right && (
                        <m.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="absolute inset-y-0 right-0 z-20 flex items-center pr-1 pl-3 rounded-r-full pointer-events-none"
                        >
                          <button
                            type="button"
                            onClick={() => scrollTabsBy(1)}
                            aria-label="Keyingi tablar"
                            className="pointer-events-auto w-6 h-6 rounded-full bg-white/75 dark:bg-black/55 border border-black/10 dark:border-white/20 flex items-center justify-center text-neutral-900 dark:text-white cursor-pointer active:scale-90 transition-transform"
                          >
                            <ChevronRight size={14} strokeWidth={2.6} />
                          </button>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </LiquidCapsule>
                </div>

                {/* Tab kontenti */}
                <div className="relative z-10 min-h-[300px] pb-[calc(env(safe-area-inset-bottom)+24px)]">
                  <AnimatePresence mode="wait">
                    <m.div
                      key={activeTab}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      transition={{ duration: 0.15 }}
                    >
                      <Suspense fallback={<TabFallback />}>
                        {renderActiveTab()}
                      </Suspense>
                    </m.div>
                  </AnimatePresence>
                </div>
              </div>
            </m.aside>
          </div>
        )}
      </AnimatePresence>,
      document.body
    );
  }
);

GroupSidebar.displayName = 'GroupSidebar';

export default GroupSidebar;