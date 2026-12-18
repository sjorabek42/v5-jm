import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector, useDispatch } from 'react-redux';
import { m } from 'framer-motion';
import { Search, UserPlus, X } from 'lucide-react';
import { selectUser } from '../redux/authSlice';
import {
  fetchContacts,
  selectContacts,
  selectContactsLoading,
  selectContactsInitialized,
} from '../redux/contactsSlice';
import { supabase } from '../config/supabaseClient';
import Avatar from '../components/ui/Avatar';
import ContactProfileModal from '../components/contacts/ContactProfileModal';
import AddContactModal from '../components/contacts/AddContactModal';
import { applyLiquidGlass } from '../utils/liquidGlass';
import { triggerHaptic } from '../utils/notificationManager';
import { useTranslation } from '../i18n';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (barcha sahifa va tablar bilan bir xil)
// ===========================================================================

const LIQUID_PILL_CONFIG = {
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

const LIQUID_CIRCLE_CONFIG = {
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

const LIQUID_CARD_CONFIG = {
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

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// ===========================================================================
// YORDAMCHI FUNKSIYALAR
// ===========================================================================

const getContactDisplayName = (contact) => {
  const saved = (contact?.saved_name || '').trim();
  if (saved) return saved;
  const full = `${contact?.profile?.first_name ?? ''} ${contact?.profile?.last_name ?? ''}`.trim();
  return full || contact?.profile?.username || 'Foydalanuvchi';
};

// Alifbo bo'yicha guruhlash (barcha tillar + '#' oxirida)
const groupByLetter = (contacts) => {
  const groups = {};

  for (let i = 0; i < contacts.length; i += 1) {
    const c = contacts[i];
    const name = getContactDisplayName(c);
    const firstChar = name.charAt(0).toUpperCase();
    const isLetter = /\p{L}/u.test(firstChar);
    const letter = isLetter ? firstChar : '#';

    if (!groups[letter]) groups[letter] = [];
    groups[letter].push(c);
  }

  return Object.entries(groups)
    .sort(([a], [b]) => {
      if (a === '#') return 1;
      if (b === '#') return -1;
      return a.localeCompare(b, undefined, { sensitivity: 'base' });
    })
    .map(([letter, items]) => [
      letter,
      items.sort((x, y) =>
        getContactDisplayName(x).localeCompare(
          getContactDisplayName(y),
          undefined,
          { sensitivity: 'base' }
        )
      ),
    ]);
};

// ===========================================================================
// LIQUID CAPSULE WRAPPER
// ===========================================================================

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_PILL_CONFIG,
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

// ===========================================================================
// SKELETON
// ===========================================================================

const ListSkeleton = () => (
  <LiquidCapsule
    config={LIQUID_CARD_CONFIG}
    radius={24}
    className="relative w-full rounded-[24px] overflow-hidden"
  >
    <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
          <div className="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="h-3.5 w-2/5 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
            <div className="h-2.5 w-1/4 rounded-full bg-black/[0.045] dark:bg-white/[0.05] animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  </LiquidCapsule>
);

// ===========================================================================
// KONTAKT QATORI (bitta umumiy Liquid karta ichida — mobile FPS uchun yengil)
// ===========================================================================

const ContactItem = memo(({ contact, onSelect }) => {
  const name = getContactDisplayName(contact);
  const [firstName, lastName] = name.trim().split(/\s+/);
  const rawUsername = (contact?.profile?.username || '').trim().replace(/^@+/, '');

  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic?.('light');
        onSelect(contact);
      }}
      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left bg-transparent border-0 outline-none cursor-pointer hover:bg-black/[0.035] dark:hover:bg-white/[0.055] active:bg-black/[0.06] dark:active:bg-white/[0.09] transition-colors"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <Avatar
        src={contact?.profile?.avatar_url}
        firstName={firstName}
        lastName={lastName}
        userId={contact?.contact_user_id}
        size="md"
      />
      <div className="flex-1 min-w-0">
        <p className="text-[14.5px] font-semibold text-neutral-900 dark:text-white truncate leading-tight">
          {name}
        </p>
        {rawUsername && (
          <p className="text-[12px] font-medium text-neutral-600 dark:text-white/55 truncate mt-0.5">
            @{rawUsername}
          </p>
        )}
      </div>
    </button>
  );
});

ContactItem.displayName = 'ContactItem';

// ===========================================================================
// ASOSIY SAHIFA
// ===========================================================================

const ContactsPage = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);

  const rawContacts = useSelector(selectContacts);
  const contacts = useMemo(
    () => (Array.isArray(rawContacts) ? rawContacts : []),
    [rawContacts]
  );
  const loading = useSelector(selectContactsLoading);
  const initialized = useSelector(selectContactsInitialized);

  const [search, setSearch] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [headerOffset, setHeaderOffset] = useState(120);
  const [selectedContact, setSelectedContact] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  const initialFetchedUserRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const floatingHeaderRef = useRef(null);
  const searchInputRef = useRef(null);

  const refreshContacts = useCallback(
    (isSilent = true) => {
      if (!currentUser?.id) return;
      dispatch(fetchContacts({ userId: currentUser.id, isSilent }));
    },
    [currentUser?.id, dispatch]
  );

  // Suzuvchi header + alohida qidiruv input balandligini aniq o'lchash
  useIsomorphicLayoutEffect(() => {
    const el = floatingHeaderRef.current;
    if (!el) return undefined;

    const updateOffset = () => {
      const next = Math.ceil(el.getBoundingClientRect().height) + 10;
      if (next > 0) {
        setHeaderOffset((prev) => (prev === next ? prev : next));
      }
    };

    updateOffset();

    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(updateOffset);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Dastlabki yuklash
  useEffect(() => {
    if (!currentUser?.id) return;
    if (initialFetchedUserRef.current === currentUser.id) return;
    initialFetchedUserRef.current = currentUser.id;
    refreshContacts(initialized);
  }, [currentUser?.id, initialized, refreshContacts]);

  // Realtime sinxronlash (fon rejimida)
  useEffect(() => {
    if (!currentUser?.id) return undefined;

    const channel = supabase
      .channel(`my-contacts-realtime-${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'contacts',
          filter: `user_id=eq.${currentUser.id}`,
        },
        () => {
          refreshContacts(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, refreshContacts]);

  // Scroll holatini faqat chegara kesib o'tilganda yangilash (FPS uchun yengil)
  const handleScroll = useCallback((e) => {
    const scrolled = e.currentTarget.scrollTop > 8;
    setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
  }, []);

  const scrollToTop = useCallback((behavior = 'smooth') => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior });
  }, []);

  // Qidiruv (ism, saqlangan nom va @username bo'yicha)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    const cleanQ = q.replace(/^@+/, '');

    return contacts.filter((c) => {
      const displayName = getContactDisplayName(c).toLowerCase();
      const profileName = `${c?.profile?.first_name ?? ''} ${c?.profile?.last_name ?? ''}`.toLowerCase();
      const username = (c?.profile?.username || '').toLowerCase().replace(/^@+/, '');

      return (
        displayName.includes(q) ||
        profileName.includes(q) ||
        (cleanQ.length > 0 && username.includes(cleanQ))
      );
    });
  }, [contacts, search]);

  const grouped = useMemo(() => groupByLetter(filtered), [filtered]);

  const handleSearchChange = useCallback((e) => {
    setSearch(e.target.value);
    if (scrollContainerRef.current && scrollContainerRef.current.scrollTop > 0) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleClearSearch = useCallback((keepFocus = false) => {
    triggerHaptic?.('light');
    setSearch('');
    if (scrollContainerRef.current && scrollContainerRef.current.scrollTop > 0) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (keepFocus) {
      searchInputRef.current?.focus();
    }
  }, []);

  const handleSearchKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        if (search) {
          e.preventDefault();
          handleClearSearch(true);
        } else {
          e.currentTarget.blur();
        }
      }
    },
    [search, handleClearSearch]
  );

  const handleSelectContact = useCallback((contact) => {
    setSelectedContact(contact);
  }, []);

  const handleCloseProfile = useCallback(() => {
    setSelectedContact(null);
  }, []);

  const handleOpenAdd = useCallback(() => {
    triggerHaptic?.('light');
    setAddOpen(true);
  }, []);

  const handleCloseAdd = useCallback(() => {
    setAddOpen(false);
  }, []);

  const handleSilentRefresh = useCallback(() => {
    refreshContacts(true);
  }, [refreshContacts]);

  const canPortal = typeof document !== 'undefined';
  const elevateGlass = isScrolled || isSearchFocused;

  return (
    <div className="relative flex-1 min-h-0 w-full overflow-hidden">
      {/* TO'LIQ BALANDLIKDAGI SCROLL RO'YXAT (kontaktlar suzuvchi header va input tagidan o'tadi) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="absolute inset-0 overflow-y-auto custom-scrollbar overscroll-y-contain"
        style={{ scrollPaddingTop: headerOffset }}
      >
        <div
          className="w-full px-3 pb-[max(24px,calc(env(safe-area-inset-bottom)+20px))] lg:max-w-2xl lg:mx-auto"
          style={{ paddingTop: headerOffset }}
        >
          {loading && !initialized ? (
            <ListSkeleton />
          ) : contacts.length === 0 ? (
            <LiquidCapsule
              config={LIQUID_CARD_CONFIG}
              radius={24}
              className="relative w-full rounded-[24px] py-16 px-6 flex flex-col items-center justify-center gap-3 text-center"
            >
              <span className="relative z-10 w-14 h-14 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.1] flex items-center justify-center text-[var(--accent)] font-bold dark:text-white/50">
                <UserPlus size={25} strokeWidth={2} />
              </span>
              <p className="relative z-10 text-[var(--accent)] font-bold font-semibold text-neutral-700 dark:text-white/70">
                {t('contacts.empty')}
              </p>
              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_PILL_CONFIG}
                radius={999}
                whileTap={{ scale: 0.95 }}
                transition={springTransition}
                onClick={handleOpenAdd}
                className="lg-chat-accent relative z-10 h-10 px-5 mt-1 rounded-full flex items-center justify-center gap-1.5 text-[var(--accent)] font-bold text-[13px] font-semibold border-0 outline-none cursor-pointer"
              >
                <UserPlus size={15} strokeWidth={2.3} className="relative z-10 " />
                <span className="relative z-10">{t('contacts.add')}</span>
              </LiquidCapsule>
            </LiquidCapsule>
          ) : filtered.length === 0 ? (
            <LiquidCapsule
              config={LIQUID_CARD_CONFIG}
              radius={24}
              className="relative w-full rounded-[24px] py-14 px-6 flex flex-col items-center justify-center gap-3 text-center"
            >
              <span className="relative z-10 w-12 h-12 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.1] flex items-center justify-center text-neutral-500 dark:text-white/45">
                <Search size={20} strokeWidth={2} />
              </span>
              <p className="relative z-10 text-[13.5px] font-medium text-neutral-600 dark:text-white/60">
                Mos kontakt topilmadi
              </p>
              <button
                type="button"
                onClick={() => handleClearSearch(false)}
                className="relative z-10 h-9 px-4 rounded-full bg-[var(--accent)]/14 text-[var(--accent)] text-[12.5px] font-semibold border border-[var(--accent)]/25 cursor-pointer active:scale-95 transition-transform"
              >
                Qidiruvni tozalash
              </button>
            </LiquidCapsule>
          ) : (
            <LiquidCapsule
              config={LIQUID_CARD_CONFIG}
              radius={24}
              className="relative w-full rounded-[24px] overflow-hidden"
            >
              <div className="relative z-10">
                {grouped.map(([letter, items], groupIdx) => (
                  <div
                    key={letter}
                    className={
                      groupIdx > 0
                        ? 'border-t border-black/[0.07] dark:border-white/[0.09]'
                        : ''
                    }
                  >
                    <div className="px-3.5 py-1.5 text-[11px] font-bold text-[var(--accent)] uppercase tracking-wider bg-black/[0.025] dark:bg-white/[0.035] border-b border-black/[0.05] dark:border-white/[0.06]">
                      {letter}
                    </div>
                    <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {items.map((c) => (
                        <ContactItem
                          key={c.contact_user_id || c.id}
                          contact={c}
                          onSelect={handleSelectContact}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </LiquidCapsule>
          )}
        </div>
      </div>

      {/* Status-bar safe-area uchun juda yengil fade (faqat scroll paytida) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-10 h-[calc(env(safe-area-inset-top)+14px)] bg-gradient-to-b from-black/[0.08] dark:from-black/38 to-transparent transition-opacity duration-200 ${
          isScrolled ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* ALOHIDA SUZUVCHI HEADER + QIDIRUV INPUT (tagidan kontaktlar ochiq o'tib ko'rinadi) */}
      <div
        ref={floatingHeaderRef}
        className="pointer-events-none absolute top-0 left-0 right-0 z-20"
      >
        <div className="w-full px-3 pt-[calc(env(safe-area-inset-top)+10px)] flex flex-col gap-2.5 lg:max-w-2xl lg:mx-auto">
          {/* 1-qator: suzuvchi sarlavha pill + qo'shish tugmasi */}
          <div className="flex items-center justify-between gap-2.5">
            <LiquidCapsule
              as={m.button}
              type="button"
              config={LIQUID_PILL_CONFIG}
              radius={999}
              whileTap={{ scale: 0.97 }}
              transition={springTransition}
              onClick={() => {
                triggerHaptic?.('light');
                scrollToTop('smooth');
              }}
              aria-label={`${t('contacts.title')} — yuqoriga qaytish`}
              className="relative h-10 px-4 rounded-full flex items-center border-0 outline-none cursor-pointer max-w-[calc(100%-52px)] overflow-hidden"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full transition-colors duration-200 pointer-events-none ${
                  isScrolled
                    ? 'bg-white/[0.34] dark:bg-[#0b0d12]/38'
                    : 'bg-white/[0.1] dark:bg-[#0b0d12]/12'
                }`}
              />
              <span className="relative z-10 flex items-baseline gap-2 min-w-0">
                <h1 className="text-[17px] font-bold text-neutral-900 dark:text-white tracking-tight truncate leading-none">
                  {t('contacts.title')}
                </h1>
                {contacts.length > 0 && (
                  <span className="text-[11.5px] font-semibold text-neutral-600 dark:text-white/55 tabular-nums shrink-0 leading-none">
                    {search.trim()
                      ? `${filtered.length}/${contacts.length}`
                      : contacts.length}
                  </span>
                )}
              </span>
            </LiquidCapsule>

            <LiquidCapsule
              as={m.button}
              type="button"
              config={LIQUID_CIRCLE_CONFIG}
              radius={999}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.9 }}
              transition={springTransition}
              onClick={handleOpenAdd}
              aria-label={t('contacts.add')}
              className="lg-chat-accent relative w-10 h-10 rounded-full flex items-center justify-center text-[var(--accent)] font-bold border-0 outline-none cursor-pointer shrink-0"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <UserPlus size={18} strokeWidth={2.3} className="relative z-10" />
            </LiquidCapsule>
          </div>

          {/* 2-qator: alohida suzuvchi Liquid Glass qidiruv input */}
          <LiquidCapsule
            config={LIQUID_PILL_CONFIG}
            radius={999}
            onClick={() => searchInputRef.current?.focus()}
            className={`relative w-full h-11 rounded-full flex items-center overflow-hidden transition-shadow duration-200 cursor-text ${
              isSearchFocused
                ? 'ring-1 ring-[var(--accent)]/45 shadow-[0_8px_28px_rgba(0,0,0,0.14)]'
                : isScrolled
                  ? 'shadow-[0_6px_22px_rgba(0,0,0,0.1)]'
                  : ''
            }`}
          >
            {/* Shaffof o'qilish qatlami: orqadagi kontaktlar ko'rinadi, matn esa doim tiniq */}
            <span
              aria-hidden="true"
              className={`absolute inset-0 rounded-full transition-colors duration-200 pointer-events-none ${
                elevateGlass
                  ? 'bg-white/[0.34] dark:bg-[#0b0d12]/38'
                  : 'bg-white/[0.1] dark:bg-[#0b0d12]/12'
              }`}
            />

            <div className="relative z-10 flex items-center w-full h-full px-3.5 gap-2">
              <Search
                size={16}
                strokeWidth={2.2}
                className={`shrink-0 transition-colors ${
                  isSearchFocused
                    ? 'text-[var(--accent)]'
                    : 'text-neutral-600 dark:text-white/60'
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={search}
                onChange={handleSearchChange}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('contacts.search')}
                className="flex-1 min-w-0 bg-transparent outline-none border-0 text-[14.5px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-600/80 dark:placeholder:text-white/50"
              />
              {search && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClearSearch(true);
                  }}
                  aria-label="Qidiruvni tozalash"
                  className="p-1.5 -mr-1 rounded-full text-neutral-600 dark:text-white/60 hover:text-neutral-900 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.1] bg-transparent border-0 cursor-pointer shrink-0 transition-colors"
                >
                  <X size={14} strokeWidth={2.5} />
                </button>
              )}
            </div>
          </LiquidCapsule>
        </div>
      </div>

      {/* Modallar -> Portal bilan document.body ga chiqariladi */}
      {canPortal &&
        createPortal(
          <div className="relative z-[1300]">
            <ContactProfileModal
              contact={selectedContact}
              onClose={handleCloseProfile}
              onRefresh={handleSilentRefresh}
            />
          </div>,
          document.body
        )}

      {canPortal &&
        createPortal(
          <div className="relative z-[1280]">
            <AddContactModal
              isOpen={addOpen}
              onClose={handleCloseAdd}
              onAdded={handleSilentRefresh}
            />
          </div>,
          document.body
        )}
    </div>
  );
};

export default memo(ContactsPage);