// ==========================================
// LinksTab.jsx — Guruhda yuborilgan havolalar (Liquid Glass)
// ==========================================

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  memo,
} from 'react';
import { m } from 'framer-motion';
import {
  Link2,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../../../config/supabaseClient';
import { formatMessageTime } from '../../../utils/formatters';
import { applyLiquidGlass } from '../../../utils/liquidGlass';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (GroupSidebar / MembersList / MediaTab / FilesTab)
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

const PAGE_SIZE = 25;

// ===========================================================================
// YORDAMCHI FUNKSIYALAR
// ===========================================================================

const parseLinkMeta = (rawMeta) => {
  if (!rawMeta) return {};
  if (typeof rawMeta === 'object') return rawMeta;
  if (typeof rawMeta === 'string') {
    try {
      const parsed = JSON.parse(rawMeta);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
};

const extractSafeUrl = (rawUrl, fallbackText = '') => {
  const candidates = [rawUrl, fallbackText];
  for (const candidate of candidates) {
    const str = (candidate || '').toString().trim();
    if (!str) continue;

    const match = str.match(/https?:\/\/[^\s<>"']+/i);
    const target = match ? match[0] : str;

    try {
      const withProto = /^https?:\/\//i.test(target)
        ? target
        : /^[^\s/]+\.[^\s]{2,}/.test(target)
          ? `https://${target}`
          : '';
      if (!withProto) continue;
      const parsed = new URL(withProto);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch {
      // keyingi nomzodni tekshirish
    }
  }
  return '';
};

const resolvePreviewImageUrl = (rawImg, baseUrl = '') => {
  const str = (rawImg || '').toString().trim();
  if (!str) return '';
  try {
    const parsed = baseUrl ? new URL(str, baseUrl) : new URL(str);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
};

const getDomain = (url) => {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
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
  <div className="px-3 pt-1 pb-2">
    <LiquidCapsule
      config={LIQUID_CARD_CONFIG}
      radius={22}
      className="relative w-full rounded-[22px] overflow-hidden"
    >
      <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 px-3.5 py-3">
            <div className="w-[52px] h-[52px] rounded-[14px] bg-black/[0.06] dark:bg-white/[0.07] animate-pulse shrink-0" />
            <div className="flex-1 flex flex-col gap-2 pt-0.5">
              <div className="h-2.5 w-1/4 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
              <div className="h-3.5 w-3/4 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
              <div className="h-2.5 w-1/2 rounded-full bg-black/[0.045] dark:bg-white/[0.05] animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </LiquidCapsule>
  </div>
);

// ===========================================================================
// BITTA HAVOLA QATORI (bitta umumiy Liquid karta ichida — mobile FPS uchun yengil)
// ===========================================================================

const LinkCard = memo(({ item }) => {
  const meta = parseLinkMeta(item.link_metadata);
  const safeUrl = extractSafeUrl(meta.url, item.content);
  const domain = getDomain(safeUrl);
  const publisher = (meta.publisher || '').toString().trim();
  const labelText = publisher || domain;
  const title = (meta.title || safeUrl || item.content || 'Havola').toString().trim();
  const desc = (meta.description || '').toString().trim();
  const imgUrl = resolvePreviewImageUrl(meta.image_url, safeUrl);
  const timeText = item.created_at ? formatMessageTime(item.created_at) : '';

  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setImgError(false);
  }, [imgUrl]);

  useEffect(() => () => clearTimeout(copyTimerRef.current), []);

  const handleCopy = useCallback(() => {
    if (!safeUrl) return;
    navigator.clipboard
      ?.writeText(safeUrl)
      .then(() => {
        setCopied(true);
        triggerHaptic?.('light');
        showToast('Havola nusxalandi', 'success');
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        showToast("Nusxalab bo'lmadi", 'error');
      });
  }, [safeUrl]);

  const LinkWrapper = safeUrl ? 'a' : 'div';
  const wrapperProps = safeUrl
    ? {
        href: safeUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        onClick: () => triggerHaptic?.('light'),
      }
    : {};

  return (
    <div className="flex items-center gap-1.5 pr-2 hover:bg-black/[0.035] dark:hover:bg-white/[0.055] active:bg-black/[0.06] dark:active:bg-white/[0.09] transition-colors group">
      <LinkWrapper
        {...wrapperProps}
        className={`flex-1 min-w-0 flex items-start gap-3 pl-3.5 py-3 pr-1 no-underline outline-none focus-visible:bg-black/[0.04] dark:focus-visible:bg-white/[0.06] ${
          safeUrl ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{ WebkitTapHighlightColor: 'transparent' }}
      >
        {/* Thumbnail yoki placeholder */}
        <div className="shrink-0 w-[52px] h-[52px] rounded-[14px] overflow-hidden bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.1] flex items-center justify-center">
          {imgUrl && !imgError ? (
            <img
              src={imgUrl}
              alt={title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
            />
          ) : (
            <Link2
              size={19}
              strokeWidth={2.1}
              className="text-[var(--accent)] opacity-80"
            />
          )}
        </div>

        {/* Matn */}
        <div className="flex-1 min-w-0">
          {labelText && (
            <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] truncate leading-tight">
              <span className="truncate">{labelText}</span>
              {safeUrl && (
                <ExternalLink
                  size={11}
                  strokeWidth={2.2}
                  className="shrink-0 opacity-65 group-hover:opacity-100 transition-opacity"
                />
              )}
            </p>
          )}
          <p className="text-[14px] font-semibold text-neutral-900 dark:text-white leading-snug line-clamp-2 mt-0.5 break-words">
            {title}
          </p>
          {desc && (
            <p className="text-[12px] text-neutral-600 dark:text-white/55 line-clamp-1 mt-0.5 break-words">
              {desc}
            </p>
          )}
          {timeText && (
            <p className="text-[10.5px] font-medium text-neutral-500 dark:text-white/45 mt-1 tabular-nums">
              {timeText}
            </p>
          )}
        </div>
      </LinkWrapper>

      {/* Nusxalash tugmasi (<a> dan tashqarida — toza HTML5) */}
      {safeUrl && (
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Havolani nusxalash"
          title="Havolani nusxalash"
          className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-neutral-500 dark:text-white/55 hover:text-[var(--accent)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] active:scale-90 transition-all bg-transparent border-0 cursor-pointer"
        >
          {copied ? (
            <Check size={15.5} strokeWidth={2.5} className="text-emerald-500" />
          ) : (
            <Copy size={15} strokeWidth={2.2} />
          )}
        </button>
      )}
    </div>
  );
});

LinkCard.displayName = 'LinkCard';

// ===========================================================================
// ASOSIY KOMPONENT
// ===========================================================================

const LinksTab = ({ groupId }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);

  const requestIdRef = useRef(0);

  const loadLinks = useCallback(
    async (startOffset = 0) => {
      if (!groupId) {
        setItems([]);
        setHasMore(false);
        setOffset(0);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const reqId = ++requestIdRef.current;
      const isInitial = startOffset === 0;

      if (isInitial) {
        setLoading(true);
        setLoadError(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const { data, error } = await supabase
          .from('messages')
          .select('id, content, link_metadata, created_at')
          .eq('group_id', groupId)
          .eq('is_deleted_for_all', false)
          .eq('message_type', 'link')
          .not('link_metadata', 'is', null)
          .order('created_at', { ascending: false })
          .range(startOffset, startOffset + PAGE_SIZE - 1);

        if (reqId !== requestIdRef.current) return;
        if (error) throw error;

        const rawRows = data ?? [];

        setItems((prev) => (isInitial ? rawRows : [...prev, ...rawRows]));
        setOffset(startOffset + rawRows.length);
        setHasMore(rawRows.length === PAGE_SIZE);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        console.error('LinksTab yuklashda xatolik:', err);
        if (isInitial) {
          setLoadError(true);
          setItems([]);
          setHasMore(false);
        } else {
          showToast("Keyingi havolalarni yuklab bo'lmadi", 'error');
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [groupId]
  );

  useEffect(() => {
    setOffset(0);
    setHasMore(false);
    loadLinks(0);
    return () => {
      requestIdRef.current += 1;
    };
  }, [groupId, loadLinks]);

  if (loading && items.length === 0) {
    return <ListSkeleton />;
  }

  if (loadError) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-12 px-4 flex flex-col items-center justify-center gap-3 text-center"
        >
          <AlertCircle size={24} strokeWidth={2} className="relative z-10 text-rose-500/90" />
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-700 dark:text-white/75">
            Havolalarni yuklab bo&apos;lmadi
          </p>
          <button
            type="button"
            onClick={() => loadLinks(0)}
            className="relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)]/14 text-[var(--accent)] text-[12.5px] font-semibold border border-[var(--accent)]/25 cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw size={13.5} strokeWidth={2.4} />
            <span>Qayta urinish</span>
          </button>
        </LiquidCapsule>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-14 px-4 flex flex-col items-center justify-center gap-2.5 text-center"
        >
          <span className="relative z-10 w-12 h-12 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.1] flex items-center justify-center text-neutral-500 dark:text-white/45">
            <Link2 size={21} strokeWidth={2} />
          </span>
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-600 dark:text-white/60">
            Havolalar yo&apos;q
          </p>
        </LiquidCapsule>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2">
      {/* Bitta ixcham Liquid Glass ro'yxat kartasi */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={22}
        className="relative w-full rounded-[22px] overflow-hidden"
      >
        <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {items.map((item) => (
            <LinkCard key={item.id} item={item} />
          ))}
        </div>
      </LiquidCapsule>

      {/* Ko'proq ko'rish pill */}
      {hasMore && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_PILL_CONFIG}
          radius={999}
          whileTap={{ scale: 0.96 }}
          disabled={loadingMore}
          onClick={() => {
            triggerHaptic?.('light');
            loadLinks(offset);
          }}
          className="self-center h-10 px-5 mt-0.5 rounded-full flex items-center justify-center gap-2 text-[12.5px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          <span className="relative z-10 flex items-center gap-1.5">
            {loadingMore ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <span>Ko&apos;proq ko&apos;rish</span>
            )}
          </span>
        </LiquidCapsule>
      )}
    </div>
  );
};

export default memo(LinksTab);