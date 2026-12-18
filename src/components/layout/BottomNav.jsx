import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { m } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector as useReduxSelector } from 'react-redux';
import { selectTotalUnreadAcrossGroups } from '../../redux/groupSlice';
import { NAV_TABS as TABS } from '../../config/navTabs';
import { useTranslation } from '../../i18n';
import {
  applyLiquidGlass,
  DOCK_GLASS_CONFIG,
  SWITCHER_GLASS_CONFIG,
} from '../../utils/liquidGlass';

const DRAG_THRESHOLD = 5;
const OVERSHOOT = 8;
const PRESS_SCALE = 1.08; // Oldin 1.42 edi — endi mayin va ixcham

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const BottomNav = memo(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const totalUnread = useReduxSelector(selectTotalUnreadAcrossGroups);
  const { t } = useTranslation();

  const navWrapRef = useRef(null);
  const navInnerRef = useRef(null);
  const glowRef = useRef(null);
  const indicatorRef = useRef(null);
  const itemRefs = useRef([]);

  const metricsRef = useRef({ items: [], navLeft: 0, navTop: 0, navWidth: 0, scaleX: 1 });
  const lensGlassRef = useRef(null);
  const finishTimerRef = useRef(null);
  const rafRef = useRef(null);
  const pendingMoveRef = useRef(null);
  const pointerCleanupRef = useRef(null);
  const activeIndexRef = useRef(0);
  const hasSnappedRef = useRef(false);

  const dragStateRef = useRef({
    pointerId: null,
    pressX: 0,
    pressY: 0,
    lastLocalX: 0,
    targetIndex: 0,
    dragging: false,
  });

  // Settings ichidagi birorta ost-sahifada bo'lsa (/settings/profile, /settings/security, ...), BottomNav ko'rinmaydi
  const isSettingsSubPage = useMemo(() => {
    const cleanPath = location.pathname.replace(/\/$/, '');
    return cleanPath.startsWith('/settings/') && cleanPath !== '/settings';
  }, [location.pathname]);

  const activeTab = useMemo(() => {
    return TABS.find((tab) => location.pathname.startsWith(tab.path))?.id || 'chats';
  }, [location.pathname]);

  const activeIndex = useMemo(() => {
    const idx = TABS.findIndex((tab) => tab.id === activeTab);
    return idx >= 0 ? idx : 0;
  }, [activeTab]);

  activeIndexRef.current = activeIndex;

  const handleNavigate = useCallback(
    (path) => {
      if (location.pathname !== path) {
        navigate(path);
      }
    },
    [navigate, location.pathname]
  );

  const applyIndicatorTransform = useCallback((x, sx = 1, sy = 1, animate = true) => {
    const indicator = indicatorRef.current;
    if (!indicator) return;
    if (!animate) {
      indicator.style.transition = 'none';
    } else if (indicator.style.transition === 'none') {
      indicator.style.transition = '';
    }
    indicator.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }, []);

  // Layout o'lchovlari faqat mount / resize / pointerdown da olinadi (pointermove da 0 reflow)
  const measureMetrics = useCallback(() => {
    const nav = navInnerRef.current;
    const indicator = indicatorRef.current;
    if (!nav) return null;

    const nr = nav.getBoundingClientRect();
    const scaleX = nr.width > 0 ? nav.clientWidth / nr.width : 1;
    const items = TABS.map((_, idx) => {
      const btn = itemRefs.current[idx];
      if (!btn) return { left: 0, width: 0, center: 0 };
      const ir = btn.getBoundingClientRect();
      const left = (ir.left - nr.left) * scaleX;
      const width = ir.width * scaleX;
      return { left, width, center: left + width / 2 };
    });

    const data = {
      items,
      navLeft: nr.left,
      navTop: nr.top,
      navWidth: nav.clientWidth,
      scaleX,
    };
    metricsRef.current = data;

    const activeMet = items[activeIndexRef.current];
    if (indicator && activeMet && activeMet.width > 0) {
      indicator.style.width = `${activeMet.width}px`;
      lensGlassRef.current?.rebuild(false);
    }

    return data;
  }, []);

  const snapToIndex = useCallback(
    (idx, animate, scale = 1) => {
      const met = metricsRef.current.items[idx];
      if (!met || met.width <= 0) return;
      const indicator = indicatorRef.current;
      if (indicator) {
        indicator.style.width = `${met.width}px`;
      }
      applyIndicatorTransform(met.left, scale, scale, animate);
    },
    [applyIndicatorTransform]
  );

  const moveGlow = useCallback((localX, localY, visible) => {
    const glow = glowRef.current;
    if (!glow) return;
    glow.style.transform = `translate3d(${localX.toFixed(1)}px, ${localY.toFixed(1)}px, 0)`;
    glow.style.opacity = visible ? '1' : '0';
  }, []);

  // Dock va Linza SVG refraksiyasini BIR MARTA ulash (bosishda hech qachon qayta yaratilmaydi)
  useEffect(() => {
    if (isSettingsSubPage || !navWrapRef.current || !indicatorRef.current) {
      return undefined;
    }

    measureMetrics();
    const dockInstance = applyLiquidGlass(navWrapRef.current, DOCK_GLASS_CONFIG);
    const lensInstance = applyLiquidGlass(indicatorRef.current, SWITCHER_GLASS_CONFIG);
    lensGlassRef.current = lensInstance;

    snapToIndex(activeIndexRef.current, false);
    hasSnappedRef.current = true;

    const ro = new ResizeObserver(() => {
      if (dragStateRef.current.pointerId !== null) return;
      measureMetrics();
      snapToIndex(activeIndexRef.current, false);
    });
    if (navInnerRef.current) {
      ro.observe(navInnerRef.current);
    }

    return () => {
      ro.disconnect();
      clearTimeout(finishTimerRef.current);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pointerCleanupRef.current) {
        pointerCleanupRef.current();
        pointerCleanupRef.current = null;
      }
      dockInstance?.destroy();
      lensInstance?.destroy();
      lensGlassRef.current = null;
      hasSnappedRef.current = false;
    };
  }, [isSettingsSubPage, measureMetrics, snapToIndex]);

  // Aktiv tab tashqaridan o'zgarganda linzani siljitish
  useEffect(() => {
    if (isSettingsSubPage) return;
    if (dragStateRef.current.pointerId !== null) return;
    if (!metricsRef.current.items.length) measureMetrics();
    snapToIndex(activeIndex, hasSnappedRef.current);
  }, [activeIndex, isSettingsSubPage, measureMetrics, snapToIndex]);

  const handlePointerDown = useCallback(
    (idx, e) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (dragStateRef.current.pointerId !== null) return;
      e.preventDefault();

      clearTimeout(finishTimerRef.current);
      const data = measureMetrics() || metricsRef.current;
      const localX = (e.clientX - data.navLeft) * data.scaleX;
      const localY = (e.clientY - data.navTop) * data.scaleX;

      dragStateRef.current = {
        pointerId: e.pointerId,
        pressX: e.clientX,
        pressY: e.clientY,
        lastLocalX: localX,
        targetIndex: idx,
        dragging: false,
      };

      indicatorRef.current?.classList.add('interacting');
      navWrapRef.current?.classList.add('engaged');
      moveGlow(localX, localY, true);
      snapToIndex(idx, true, PRESS_SCALE);

      const flushMove = () => {
        rafRef.current = null;
        const move = pendingMoveRef.current;
        const state = dragStateRef.current;
        if (!move || state.pointerId === null) return;

        const mData = metricsRef.current;
        const curLocalX = (move.clientX - mData.navLeft) * mData.scaleX;
        const curLocalY = (move.clientY - mData.navTop) * mData.scaleX;

        if (!state.dragging) {
          const dx = Math.abs(move.clientX - state.pressX);
          const dy = Math.abs(move.clientY - state.pressY);
          if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
            state.dragging = true;
            navInnerRef.current?.classList.add('dragging');
          }
        }

        moveGlow(curLocalX, curLocalY, true);

        if (state.dragging) {
          const w = mData.items[activeIndexRef.current]?.width || mData.items[0]?.width || 0;
          const x = clamp(curLocalX - w / 2, -OVERSHOOT, mData.navWidth - w + OVERSHOOT);
          const vx = curLocalX - state.lastLocalX;
          state.lastLocalX = curLocalX;

          // Suyuqlikdek yengil cho'zilish (hajmi kattalashib ketmaydi)
          const stretch = clamp(Math.abs(vx) * 0.004, 0, 0.06);
          applyIndicatorTransform(
            x,
            PRESS_SCALE + stretch,
            PRESS_SCALE - stretch * 0.55,
            false
          );

          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < mData.items.length; i++) {
            const d = Math.abs(curLocalX - mData.items[i].center);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
          state.targetIndex = best;
        }
      };

      const onPointerMove = (ev) => {
        if (ev.pointerId !== dragStateRef.current.pointerId) return;
        pendingMoveRef.current = { clientX: ev.clientX, clientY: ev.clientY };
        if (!rafRef.current) {
          rafRef.current = requestAnimationFrame(flushMove);
        }
      };

      const clearListeners = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        pendingMoveRef.current = null;
        pointerCleanupRef.current = null;
      };

      const settleDown = () => {
        if (glowRef.current) glowRef.current.style.opacity = '0';
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = setTimeout(() => {
          indicatorRef.current?.classList.remove('interacting');
          navWrapRef.current?.classList.remove('engaged');
        }, 180);
      };

      const onPointerUp = (ev) => {
        const state = dragStateRef.current;
        if (ev.pointerId !== state.pointerId) return;
        clearListeners();

        const targetIdx = state.targetIndex;
        state.pointerId = null;
        state.dragging = false;

        navInnerRef.current?.classList.remove('dragging');
        snapToIndex(targetIdx, true, 1);
        settleDown();

        const targetTab = TABS[targetIdx];
        if (targetTab) {
          handleNavigate(targetTab.path);
        }
      };

      const onPointerCancel = (ev) => {
        const state = dragStateRef.current;
        if (ev.pointerId !== state.pointerId) return;
        clearListeners();

        state.pointerId = null;
        state.dragging = false;

        navInnerRef.current?.classList.remove('dragging');
        snapToIndex(activeIndexRef.current, true, 1);
        settleDown();
      };

      pointerCleanupRef.current = clearListeners;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
    },
    [applyIndicatorTransform, handleNavigate, measureMetrics, moveGlow, snapToIndex]
  );

  // Ost-sahifalarda BottomNav komponentini render qilmaymiz
  if (isSettingsSubPage) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 left-0 right-0 z-50 px-4 flex justify-center pointer-events-none select-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <m.nav
        ref={navWrapRef}
        data-radius="999"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-auto w-full max-w-[360px] lg-dock"
      >
        <div
          ref={navInnerRef}
          className="lg-nav-inner"
          style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}
        >
          <div className="lg-nav-glow-clip" aria-hidden="true">
            <div ref={glowRef} className="lg-nav-glow" />
          </div>

          <div
            ref={indicatorRef}
            data-radius="999"
            className="lg-indicator"
            aria-hidden="true"
          />

          {TABS.map(({ id, path, label, Icon }, idx) => {
            const isActive = activeTab === id;
            const showBadge = id === 'chats' && totalUnread > 0;
            const tabLabel = t(`nav.${id}`) || label;

            return (
              <m.button
                key={id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onPointerDown={(e) => handlePointerDown(idx, e)}
                onClick={(e) => {
                  if (e.detail === 0) handleNavigate(path);
                }}
                className="relative z-10 h-full flex flex-col items-center justify-center rounded-full cursor-pointer outline-none bg-transparent border-0 group"
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <m.div
                  animate={{
                    scale: isActive ? 1.05 : 0.98,
                    y: isActive ? -0.5 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                  className="relative flex flex-col items-center gap-0.5 pointer-events-none"
                >
                  <div className="relative">
                    <Icon
                      size={22}
                      strokeWidth={isActive ? 2.5 : 1.9}
                      className={`transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--accent)] drop-shadow-[0_2px_8px_rgba(var(--accent-rgb,59,130,246),0.45)]'
                          : 'text-neutral-700 dark:text-white/75 group-hover:text-neutral-950 dark:group-hover:text-white'
                      }`}
                    />

                    {showBadge && (
                      <m.span
                        initial={{ scale: 0, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                        className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full
                                   bg-gradient-to-tr from-red-600 via-rose-500 to-pink-500 text-white
                                   text-[10px] font-extrabold flex items-center justify-center
                                   shadow-[0_3px_10px_rgba(239,68,68,0.6)] border border-white/60 dark:border-white/25"
                      >
                        {totalUnread > 99 ? '99+' : totalUnread}
                      </m.span>
                    )}
                  </div>

                  <span
                    className={`text-[10.5px] font-semibold tracking-tight transition-colors duration-150 ${
                      isActive
                        ? 'text-[var(--accent)] font-bold'
                        : 'text-neutral-700 dark:text-white/75 group-hover:text-neutral-950 dark:group-hover:text-white'
                    }`}
                  >
                    {tabLabel}
                  </span>
                </m.div>
              </m.button>
            );
          })}
        </div>
      </m.nav>
    </div>
  );
});

BottomNav.displayName = 'BottomNav';

export default BottomNav;