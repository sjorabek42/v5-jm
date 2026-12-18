// ==========================================
// MediaTab.jsx — Rasmlar va Videolar galereyasi (Liquid Glass)
// ==========================================

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  Play,
  ZoomIn,
  LayoutGrid,
  Image as ImageIcon,
  Film,
  ImageOff,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../../config/supabaseClient';
import { applyLiquidGlass } from '../../../utils/liquidGlass';
import { triggerHaptic } from '../../../utils/notificationManager';
import MediaViewerModal from '../../ui/MediaViewerModal';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (GroupSidebar / MembersList bilan bir xil)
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

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

const PAGE_SIZE = 24;

const resolveMediaUrl = (rawUrl) => {
  const raw = (rawUrl || '').toString().trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(raw)) return raw;
  try {
    const { data } = supabase.storage.from('media').getPublicUrl(raw);
    return data?.publicUrl || raw;
  } catch {
    return raw;
  }
};

const getVideoPreviewSrc = (url) => {
  if (!url || /^(data:|blob:)/i.test(url) || url.includes('#')) return url;
  return `${url}#t=0.001`;
};

const isVideoItem = (item) =>
  item?.message_type === 'video' || Boolean(item?.mime_type?.startsWith('video/'));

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
// LIGHTBOX (PORTAL -> document.body, har doim tab va header ustida)
// ===========================================================================

const Lightbox = ({ items, index, onChangeIndex, onClose, canDownload = true }) => {
  const item = items[index];

  useEffect(() => {
    if (!item || items.length < 2) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        onChangeIndex((prev) => (prev === null ? prev : (prev + 1) % items.length));
      } else if (e.key === 'ArrowLeft') {
        onChangeIndex((prev) =>
          prev === null ? prev : (prev - 1 + items.length) % items.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, items.length, onChangeIndex]);

  if (!item) return null;

  const isVideo = isVideoItem(item);
  const resolvedUrl = resolveMediaUrl(item.file_url);

  return (
    <div className="relative z-[1300]">
      <MediaViewerModal
        isOpen={Boolean(item)}
        onClose={onClose}
        type={isVideo ? 'video' : 'image'}
        url={resolvedUrl}
        fileName={item.file_name || (isVideo ? 'video.mp4' : 'image.jpg')}
        mimeType={item.mime_type}
        canDownload={canDownload}
        caption={item.content}
      />
    </div>
  );
};

// ===========================================================================
// YENIGIL VA TEZ MEDIA TILE (Liquid Glass filtrisiz — mobile FPS uchun)
// ===========================================================================

const MediaTile = memo(({ item, onOpen, canDownload }) => {
  const [hasError, setHasError] = useState(false);
  const isVideo = isVideoItem(item);
  const resolvedUrl = resolveMediaUrl(item.file_url);
  const previewSrc = isVideo ? getVideoPreviewSrc(resolvedUrl) : resolvedUrl;

  useEffect(() => {
    setHasError(false);
  }, [resolvedUrl]);

  const preventSave = (e) => {
    if (!canDownload) e.preventDefault();
  };

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={item.file_name || (isVideo ? 'Video' : 'Rasm')}
      className="relative aspect-square overflow-hidden bg-black/[0.06] dark:bg-white/[0.06] group border-0 p-0 outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
      style={{ WebkitTapHighlightColor: 'transparent' }}
      onContextMenu={preventSave}
    >
      {hasError || !resolvedUrl ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-neutral-500 dark:text-white/40">
          {isVideo ? (
            <Film size={20} strokeWidth={1.8} />
          ) : (
            <ImageOff size={20} strokeWidth={1.8} />
          )}
        </div>
      ) : isVideo ? (
        <>
          <video
            src={previewSrc}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 group-active:scale-95"
            preload="metadata"
            muted
            playsInline
            draggable={false}
            onError={() => setHasError(true)}
            onContextMenu={preventSave}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10 group-hover:from-black/45 transition-colors"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <span className="w-9 h-9 rounded-full bg-black/42 border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(0,0,0,0.28)] flex items-center justify-center transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
              <Play size={15} fill="white" className="text-white ml-0.5" />
            </span>
          </span>
        </>
      ) : (
        <img
          src={previewSrc}
          alt={item.file_name || ''}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 group-active:scale-95"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setHasError(true)}
          onContextMenu={preventSave}
        />
      )}
    </button>
  );
});

MediaTile.displayName = 'MediaTile';

// ===========================================================================
// SKELETON
// ===========================================================================

const GridSkeleton = () => (
  <div className="px-3 pt-1 pb-2">
    <LiquidCapsule
      config={LIQUID_CARD_CONFIG}
      radius={22}
      className="relative w-full rounded-[22px] overflow-hidden"
    >
      <div className="relative z-10 grid grid-cols-3 gap-[2px] p-[2px]">
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            className="aspect-square rounded-[4px] bg-black/[0.06] dark:bg-white/[0.07] animate-pulse"
          />
        ))}
      </div>
    </LiquidCapsule>
  </div>
);

// ===========================================================================
// ASOSIY KOMPONENT
// ===========================================================================

const MediaTab = ({ groupId, canDownload = true }) => {
  const [items, setItems] = useState([]);
  const [isLoading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  useEffect(() => {
    setActiveFilter('all');
    setVisibleCount(PAGE_SIZE);
    setLightboxIdx(null);
  }, [groupId]);

  useEffect(() => {
    if (!groupId) {
      setItems([]);
      setLoading(false);
      return undefined;
    }

    let isCancelled = false;

    const fetchMedia = async () => {
      setLoading(true);
      setLoadError(false);

      try {
        const { data, error } = await supabase
          .from('messages')
          .select('id, file_url, file_name, message_type, created_at, mime_type, content')
          .eq('group_id', groupId)
          .eq('is_deleted_for_all', false)
          .in('message_type', ['image', 'video'])
          .order('created_at', { ascending: false })
          .limit(120);

        if (error) throw error;
        if (!isCancelled) {
          setItems((data ?? []).filter((item) => Boolean(item?.file_url)));
        }
      } catch (err) {
        console.error('MediaTab yuklashda xatolik:', err);
        if (!isCancelled) {
          setLoadError(true);
          setItems([]);
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchMedia();
    return () => {
      isCancelled = true;
    };
  }, [groupId]);

  const counts = useMemo(() => {
    let images = 0;
    let videos = 0;
    for (const item of items) {
      if (isVideoItem(item)) videos += 1;
      else images += 1;
    }
    return { all: items.length, image: images, video: videos };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFilter === 'image') return items.filter((it) => !isVideoItem(it));
    if (activeFilter === 'video') return items.filter((it) => isVideoItem(it));
    return items;
  }, [items, activeFilter]);

  const displayedItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const handleFilterChange = useCallback((nextFilter) => {
    triggerHaptic?.('light');
    setActiveFilter(nextFilter);
    setVisibleCount(PAGE_SIZE);
    setLightboxIdx(null);
  }, []);

  const canPortal = typeof document !== 'undefined';
  const showFilterBar = counts.image > 0 && counts.video > 0;

  if (isLoading) return <GridSkeleton />;

  if (loadError) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-12 px-4 flex flex-col items-center justify-center gap-2.5 text-center"
        >
          <AlertCircle
            size={24}
            strokeWidth={2}
            className="relative z-10 text-rose-500/90"
          />
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-700 dark:text-white/75">
            Media fayllarni yuklab bo&apos;lmadi
          </p>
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
            <ZoomIn size={21} strokeWidth={2} />
          </span>
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-600 dark:text-white/60">
            Rasm va video yo&apos;q
          </p>
        </LiquidCapsule>
      </div>
    );
  }

  const filterOptions = [
    { id: 'all', label: 'Hammasi', count: counts.all, Icon: LayoutGrid },
    { id: 'image', label: 'Rasmlar', count: counts.image, Icon: ImageIcon },
    { id: 'video', label: 'Videolar', count: counts.video, Icon: Film },
  ];

  return (
    <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2">
      {/* Ixcham Liquid Glass filtr (rasm va video ikkalasi ham bo'lganda) */}
      {showFilterBar && (
        <LiquidCapsule
          config={LIQUID_PILL_CONFIG}
          radius={999}
          className="relative w-full rounded-full p-1 flex items-center"
        >
          <div className="relative z-10 grid grid-cols-3 gap-0.5 w-full">
            {filterOptions.map(({ id, label, count, Icon }) => {
              const isActive = activeFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleFilterChange(id)}
                  className={`relative flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors border-0 bg-transparent outline-none cursor-pointer ${
                    isActive
                      ? 'text-[var(--accent)]'
                      : 'text-neutral-600 dark:text-white/65 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  {isActive && (
                    <m.span
                      layoutId="mediaTabFilterPill"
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
                  <Icon size={13.5} strokeWidth={isActive ? 2.4 : 2} className="shrink-0" />
                  <span className="truncate">{label}</span>
                  <span className="text-[11px] opacity-65 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </LiquidCapsule>
      )}

      {/* Bitta toza Liquid Glass galereya kartasi */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={22}
        className="relative w-full rounded-[22px] overflow-hidden"
      >
        <div className="relative z-10 grid grid-cols-3 gap-[2px] p-[2px]">
          {displayedItems.map((item, idx) => (
            <MediaTile
              key={item.id}
              item={item}
              canDownload={canDownload}
              onOpen={() => {
                triggerHaptic?.('light');
                setLightboxIdx(idx);
              }}
            />
          ))}
        </div>
      </LiquidCapsule>

      {/* Ko'proq yuklash pill */}
      {filteredItems.length > visibleCount && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_PILL_CONFIG}
          radius={999}
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            triggerHaptic?.('light');
            setVisibleCount((c) => c + PAGE_SIZE);
          }}
          className="self-center h-10 px-5 mt-0.5 rounded-full flex items-center justify-center text-[12.5px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer"
        >
          <span className="relative z-10 tabular-nums">
            Ko&apos;proq yuklash ({filteredItems.length - visibleCount})
          </span>
        </LiquidCapsule>
      )}

      {/* Lightbox -> Portal bilan document.body ga chiqariladi */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {lightboxIdx !== null && (
              <Lightbox
                items={filteredItems}
                index={lightboxIdx}
                onChangeIndex={setLightboxIdx}
                onClose={() => setLightboxIdx(null)}
                canDownload={canDownload}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default memo(MediaTab);