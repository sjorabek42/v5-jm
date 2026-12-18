import { Outlet, useLocation } from 'react-router-dom';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import MasterDetailShell from './MasterDetailShell';
import NoChatSelected from './NoChatSelected';
import Loader from '../ui/Loader';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { applyLiquidGlass } from '../../utils/liquidGlass';

// Lazy: /chats deyarli har bir sessiyada zudlik bilan kerak bo'lsa-da, uni
// asosiy bundle'dan alohida ushlab turish parse/execute vaqtini kamaytiradi.
const ChatsListPage = lazy(() => import('../../pages/ChatsListPage'));

// Chat ro'yxati kengligi chegaralari
const DEFAULT_MASTER_WIDTH = 380;
const MIN_MASTER_WIDTH = 280;
const MAX_MASTER_WIDTH = 560;
const MIN_DETAIL_WIDTH = 400; // O'ng tarafdagi chat paneli siqilib qolmasligi uchun
const STORAGE_KEY = 'chats_shell_master_width';

// Haqiqiy SVG refraksiya konfiguratsiyalari (blur: 0 — oddiy blur emas)
const HANDLE_GLASS_CONFIG = {
  glassThickness: 36,
  bezelWidth: 6,
  ior: 1.62,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.48,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.94,
  balancedSpecular: true,
};

const BADGE_GLASS_CONFIG = {
  glassThickness: 54,
  bezelWidth: 12,
  ior: 1.58,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.15,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const readSavedWidth = () => {
  if (typeof window === 'undefined') return DEFAULT_MASTER_WIDTH;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= MIN_MASTER_WIDTH && parsed <= MAX_MASTER_WIDTH) {
      return Math.round(parsed);
    }
  } catch {
    // localStorage cheklangan bo'lsa default qiymat ishlatiladi
  }
  return DEFAULT_MASTER_WIDTH;
};

const saveWidth = (width) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(Math.round(width)));
  } catch {
    // Xotiraga yozish imkoni bo'lmasa xatolik bermaymiz
  }
};

const getBounds = (containerWidth) => {
  const safeWidth = containerWidth > 0 ? containerWidth : 1280;
  const maxByViewport = Math.max(MIN_MASTER_WIDTH, safeWidth - MIN_DETAIL_WIDTH);
  return {
    min: MIN_MASTER_WIDTH,
    max: Math.min(MAX_MASTER_WIDTH, maxByViewport),
  };
};

const clampWidth = (rawValue, containerWidth) => {
  const { min, max } = getBounds(containerWidth);
  const rounded = Math.round(rawValue);
  const width = Math.min(max, Math.max(min, rounded));
  const bound = rawValue <= min ? 'min' : rawValue >= max ? 'max' : null;
  return { width, bound, min, max };
};

const formatBadgeText = (width, bound, isReset = false) => {
  if (isReset) return `${width} px · Standart`;
  if (bound === 'min') return `Min · ${width} px`;
  if (bound === 'max') return `Max · ${width} px`;
  return `${width} px`;
};

const LiquidGlassLens = ({
  as: Component = 'div',
  config,
  radius = 999,
  className = '',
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

  const handlePointerEnter = useCallback((e) => {
    if (e.pointerType !== 'mouse') return;
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
      scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
    };
  }, []);

  const handlePointerMove = useCallback((e) => {
    if (e.pointerType !== 'mouse') return;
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
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ptRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, []);

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

const ChatsShell = () => {
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const isDetailRoute = location.pathname.startsWith('/chat/');

  const [preferredWidth, setPreferredWidth] = useState(readSavedWidth);
  const [containerWidth, setContainerWidth] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth : 1280)
  );
  const [isDragging, setIsDragging] = useState(false);
  const [showBadge, setShowBadge] = useState(false);

  const shellRef = useRef(null);
  const resizerRef = useRef(null);
  const badgeRef = useRef(null);
  const badgeTextRef = useRef(null);
  const badgeTimerRef = useRef(null);
  const rafDragRef = useRef(null);
  const bodyStyleRef = useRef({ cursor: '', userSelect: '' });
  const containerWidthRef = useRef(containerWidth);

  const dragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startWidth: DEFAULT_MASTER_WIDTH,
    currentWidth: DEFAULT_MASTER_WIDTH,
    bound: null,
    moved: false,
  });

  // Konteyner kengligini kuzatish (oyna kichrayganda/kattayganda o'zini moslashi uchun)
  useLayoutEffect(() => {
    if (!isDesktop) return undefined;
    const el = shellRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) {
        containerWidthRef.current = w;
        setContainerWidth(w);
      }
    };

    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize, { passive: true });
      return () => window.removeEventListener('resize', updateSize);
    }

    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isDesktop]);

  const { width: activeWidth, min: minWidth, max: maxWidth } = useMemo(
    () => clampWidth(preferredWidth, containerWidth),
    [preferredWidth, containerWidth]
  );

  // Badge matnini DOM orqali bevosita yangilash (drag vaqtida React re-render'siz)
  const syncBadgeDom = useCallback((width, bound, isReset = false) => {
    if (badgeTextRef.current) {
      badgeTextRef.current.textContent = formatBadgeText(width, bound, isReset);
    }
    if (badgeRef.current) {
      if (bound) badgeRef.current.setAttribute('data-bound', bound);
      else badgeRef.current.removeAttribute('data-bound');
    }
    if (resizerRef.current) {
      if (bound) resizerRef.current.setAttribute('data-bound', bound);
      else resizerRef.current.removeAttribute('data-bound');
    }
  }, []);

  const flashBadge = useCallback((width, bound, isReset = false, duration = 900) => {
    setShowBadge(true);
    if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
    requestAnimationFrame(() => syncBadgeDom(width, bound, isReset));
    badgeTimerRef.current = setTimeout(() => {
      if (!dragRef.current.active) setShowBadge(false);
      badgeTimerRef.current = null;
    }, duration);
  }, [syncBadgeDom]);

  const restoreBodyStyles = useCallback(() => {
    if (typeof document === 'undefined') return;
    document.body.style.cursor = bodyStyleRef.current.cursor;
    document.body.style.userSelect = bodyStyleRef.current.userSelect;
  }, []);

  const finishDrag = useCallback((e) => {
    const drag = dragRef.current;
    if (!drag.active) return;

    drag.active = false;
    if (rafDragRef.current) {
      cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = null;
    }

    if (e?.currentTarget?.releasePointerCapture && drag.pointerId != null) {
      try {
        if (e.currentTarget.hasPointerCapture?.(drag.pointerId)) {
          e.currentTarget.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Capture allaqachon bo'shatilgan bo'lishi mumkin
      }
    }

    drag.pointerId = null;
    restoreBodyStyles();
    setIsDragging(false);

    if (drag.moved) {
      setPreferredWidth(drag.currentWidth);
      saveWidth(drag.currentWidth);
      flashBadge(drag.currentWidth, drag.bound, false, 650);
    } else {
      setShowBadge(false);
      resizerRef.current?.removeAttribute('data-bound');
    }
  }, [restoreBodyStyles, flashBadge]);

  // Unmount yoki desktop->mobile o'tishda xavfsiz tozalash
  useEffect(() => {
    return () => {
      if (rafDragRef.current) cancelAnimationFrame(rafDragRef.current);
      if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
      if (dragRef.current.active) {
        dragRef.current.active = false;
        restoreBodyStyles();
      }
    };
  }, [restoreBodyStyles, isDesktop]);

  const handlePointerDown = useCallback((e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const target = e.currentTarget;
    target.focus?.({ preventScroll: true });

    if (badgeTimerRef.current) {
      clearTimeout(badgeTimerRef.current);
      badgeTimerRef.current = null;
    }

    bodyStyleRef.current = {
      cursor: document.body.style.cursor,
      userSelect: document.body.style.userSelect,
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const startState = clampWidth(activeWidth, containerWidthRef.current);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: startState.width,
      currentWidth: startState.width,
      bound: startState.bound,
      moved: false,
    };

    try {
      target.setPointerCapture?.(e.pointerId);
    } catch {
      // Ba'zi WebView'larda pointer capture qo'llanmasligi mumkin
    }

    setIsDragging(true);
    setShowBadge(true);
    requestAnimationFrame(() => syncBadgeDom(startState.width, startState.bound));
  }, [activeWidth, syncBadgeDom]);

  const handlePointerMove = useCallback((e) => {
    const drag = dragRef.current;
    if (!drag.active || (drag.pointerId != null && e.pointerId !== drag.pointerId)) return;

    const deltaX = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 2) drag.moved = true;

    const next = clampWidth(drag.startWidth + deltaX, containerWidthRef.current);
    drag.currentWidth = next.width;
    drag.bound = next.bound;

    if (!rafDragRef.current) {
      rafDragRef.current = requestAnimationFrame(() => {
        rafDragRef.current = null;
        if (shellRef.current) {
          shellRef.current.style.setProperty('--chats-master-w', `${drag.currentWidth}px`);
        }
        syncBadgeDom(drag.currentWidth, drag.bound);
      });
    }
  }, [syncBadgeDom]);

  const applyInstantWidth = useCallback((rawValue, isReset = false) => {
    const next = clampWidth(rawValue, containerWidthRef.current);
    setPreferredWidth(next.width);
    saveWidth(next.width);
    if (shellRef.current) {
      shellRef.current.style.setProperty('--chats-master-w', `${next.width}px`);
    }
    flashBadge(next.width, next.bound, isReset, 950);
  }, [flashBadge]);

  const handleDoubleClick = useCallback(() => {
    applyInstantWidth(DEFAULT_MASTER_WIDTH, true);
  }, [applyInstantWidth]);

  const handleKeyDown = useCallback((e) => {
    const step = e.shiftKey ? 48 : 20;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      applyInstantWidth(activeWidth - step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      applyInstantWidth(activeWidth + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      applyInstantWidth(minWidth);
    } else if (e.key === 'End') {
      e.preventDefault();
      applyInstantWidth(maxWidth);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      applyInstantWidth(DEFAULT_MASTER_WIDTH, true);
    }
  }, [activeWidth, minWidth, maxWidth, applyInstantWidth]);

  const masterContent = useMemo(
    () => (
      <Suspense fallback={<Loader />}>
        <ChatsListPage />
      </Suspense>
    ),
    []
  );

  // Mobilda avvalgi MasterDetailShell to'liq o'zgarishsiz ishlaydi
  if (!isDesktop) {
    return (
      <MasterDetailShell
        master={masterContent}
        detail={<Outlet />}
        hasDetail={isDetailRoute}
        emptyDetail={<NoChatSelected />}
        masterWidth={DEFAULT_MASTER_WIDTH}
      />
    );
  }

  return (
    <div
      ref={shellRef}
      data-resizing={isDragging ? 'true' : undefined}
      style={{ '--chats-master-w': `${activeWidth}px` }}
      className="lg-shell relative flex flex-1 h-full w-full min-h-0 min-w-0 overflow-hidden bg-[#eff2f7] dark:bg-[#050507] transition-colors duration-300"
    >
      {/* Chap panel: ChatsListPage */}
      <section
        aria-label="Chatlar ro'yxati"
        className="lg-shell-master relative z-10 h-full min-w-0 min-h-0 flex flex-col overflow-hidden"
      >
        {masterContent}
      </section>

      {/* O'ng panel: Faol chat yoki NoChatSelected */}
      <main className="lg-shell-detail relative z-10 flex-1 h-full min-w-0 min-h-0 flex flex-col overflow-hidden">
        {isDetailRoute ? <Outlet /> : <NoChatSelected />}
      </main>

      {/* Surish paytida ichki xabar/video/hover lar kursorni tortib ketmasligi uchun shaffof qatlam */}
      {isDragging && (
        <div
          className="fixed inset-0 z-30 cursor-col-resize bg-transparent"
          aria-hidden="true"
        />
      )}

      {/* Haqiqiy Liquid Glass ajratgich va kapsula tutqich */}
      <div
        ref={resizerRef}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Chatlar ro'yxati enini o'zgartirish"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={activeWidth}
        title="Surish: enini o'zgartirish · Ikki marta bosish: 380px ga tiklash"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        className="lg-shell-resizer"
      >
        <span className="lg-shell-seam" aria-hidden="true" />
        <LiquidGlassLens
          config={HANDLE_GLASS_CONFIG}
          radius={999}
          className="lg-shell-handle"
        >
          <span className="lg-shell-grip" aria-hidden="true" />
        </LiquidGlassLens>
      </div>

      {/* Surish yoki klaviatura paytida enini / chegarani ko'rsatadigan Liquid kapsula */}
      <AnimatePresence>
        {showBadge && (
          <div
            ref={badgeRef}
            className="pointer-events-none"
            aria-hidden="true"
          >
            <LiquidGlassLens
              as={m.div}
              config={BADGE_GLASS_CONFIG}
              radius={999}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="lg-shell-badge"
            >
              <span ref={badgeTextRef} className="relative z-10">
                {formatBadgeText(activeWidth, null)}
              </span>
            </LiquidGlassLens>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatsShell;