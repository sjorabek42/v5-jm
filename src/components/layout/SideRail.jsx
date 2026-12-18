import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { m } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectTotalUnreadAcrossGroups } from '../../redux/groupSlice';
import { selectUser } from '../../redux/authSlice';
import { NAV_TABS as TABS } from '../../config/navTabs';
import Avatar from '../ui/Avatar';
import { useTranslation } from '../../i18n';
import {
  applyLiquidGlass,
  DOCK_GLASS_CONFIG,
  SWITCHER_GLASS_CONFIG,
} from '../../utils/liquidGlass';

const DRAG_THRESHOLD = 5;
const OVERSHOOT = 8;
const PRESS_SCALE = 1.06;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/**
 * BottomNav'ning desktop hamkasbi — bir xil TABS ro'yxati, bir xil haqiqiy
 * SVG refraksiyali "liquid glass" tili (vertikal drag va lens effekti bilan).
 */
const SideRail = memo(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const totalUnread = useSelector(selectTotalUnreadAcrossGroups);
  const currentUser = useSelector(selectUser);
  const { t } = useTranslation();

  const railWrapRef = useRef(null);
  const railInnerRef = useRef(null);
  const tabsRef = useRef(null);
  const glowRef = useRef(null);
  const indicatorRef = useRef(null);
  const itemRefs = useRef([]);

  const metricsRef = useRef({
    items: [],
    navLeft: 0,
    navTop: 0,
    innerScaleX: 1,
    innerScaleY: 1,
    tabsTop: 0,
    tabsHeight: 0,
    scaleY: 1,
  });
  const lensGlassRef = useRef(null);
  const finishTimerRef = useRef(null);
  const rafRef = useRef(null);
  const hoverRafRef = useRef(null);
  const pendingMoveRef = useRef(null);
  const pendingHoverRef = useRef(null);
  const pointerCleanupRef = useRef(null);
  const activeIndexRef = useRef(0);
  const hasSnappedRef = useRef(false);

  const dragStateRef = useRef({
    pointerId: null,
    pressX: 0,
    pressY: 0,
    lastLocalY: 0,
    targetIndex: 0,
    dragging: false,
  });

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
      if (!location.pathname.startsWith(path)) navigate(path);
    },
    [navigate, location.pathname]
  );

  const applyIndicatorTransform = useCallback((y, sx = 1, sy = 1, animate = true) => {
    const indicator = indicatorRef.current;
    if (!indicator) return;
    if (!animate) {
      indicator.style.transition = 'none';
    } else if (indicator.style.transition === 'none') {
      indicator.style.transition = '';
    }
    indicator.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }, []);

  // Layout o'lchovlari faqat mount / resize / pointerenter / pointerdown da olinadi
  const measureMetrics = useCallback(() => {
    const inner = railInnerRef.current;
    const tabs = tabsRef.current;
    const indicator = indicatorRef.current;
    if (!inner || !tabs) return null;

    const nr = inner.getBoundingClientRect();
    const tr = tabs.getBoundingClientRect();
    const innerScaleX = nr.width > 0 ? inner.clientWidth / nr.width : 1;
    const innerScaleY = nr.height > 0 ? inner.clientHeight / nr.height : 1;
    const scaleY = tr.height > 0 ? tabs.clientHeight / tr.height : 1;

    const items = TABS.map((_, idx) => {
      const btn = itemRefs.current[idx];
      if (!btn) return { top: 0, height: 0, center: 0 };
      const ir = btn.getBoundingClientRect();
      const top = (ir.top - tr.top) * scaleY;
      const height = ir.height * scaleY;
      return { top, height, center: top + height / 2 };
    });

    const data = {
      items,
      navLeft: nr.left,
      navTop: nr.top,
      innerScaleX,
      innerScaleY,
      tabsTop: tr.top,
      tabsHeight: tabs.clientHeight,
      scaleY,
    };
    metricsRef.current = data;

    const activeMet = items[activeIndexRef.current];
    if (indicator && activeMet && activeMet.height > 0) {
      indicator.style.height = `${activeMet.height}px`;
      lensGlassRef.current?.rebuild(false);
    }

    return data;
  }, []);

  const snapToIndex = useCallback(
    (idx, animate, scale = 1) => {
      const met = metricsRef.current.items[idx];
      if (!met || met.height <= 0) return;
      const indicator = indicatorRef.current;
      if (indicator) {
        indicator.style.height = `${met.height}px`;
      }
      applyIndicatorTransform(met.top, scale, scale, animate);
    },
    [applyIndicatorTransform]
  );

  const moveGlow = useCallback((localX, localY, visible) => {
    const glow = glowRef.current;
    if (!glow) return;
    glow.style.transform = `translate3d(${localX.toFixed(1)}px, ${localY.toFixed(1)}px, 0)`;
    glow.style.opacity = visible ? '1' : '0';
  }, []);

  // Rail va Linza SVG refraksiyasini BIR MARTA ulash
  useEffect(() => {
    if (!railWrapRef.current || !indicatorRef.current) return undefined;

    measureMetrics();
    const railInstance = applyLiquidGlass(railWrapRef.current, DOCK_GLASS_CONFIG);
    const lensInstance = applyLiquidGlass(indicatorRef.current, SWITCHER_GLASS_CONFIG);
    lensGlassRef.current = lensInstance;

    snapToIndex(activeIndexRef.current, false);
    hasSnappedRef.current = true;

    const ro = new ResizeObserver(() => {
      if (dragStateRef.current.pointerId !== null) return;
      measureMetrics();
      snapToIndex(activeIndexRef.current, false);
    });
    if (railInnerRef.current) ro.observe(railInnerRef.current);
    if (tabsRef.current) ro.observe(tabsRef.current);

    return () => {
      ro.disconnect();
      clearTimeout(finishTimerRef.current);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (hoverRafRef.current) {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = null;
      }
      if (pointerCleanupRef.current) {
        pointerCleanupRef.current();
        pointerCleanupRef.current = null;
      }
      railInstance?.destroy();
      lensInstance?.destroy();
      lensGlassRef.current = null;
      hasSnappedRef.current = false;
    };
  }, [measureMetrics, snapToIndex]);

  // Aktiv tab tashqaridan o'zgarganda linzani mos joyga siljitish
  useEffect(() => {
    if (dragStateRef.current.pointerId !== null) return;
    if (!metricsRef.current.items.length) measureMetrics();
    snapToIndex(activeIndex, hasSnappedRef.current);
  }, [activeIndex, measureMetrics, snapToIndex]);

  // Desktop hover paytida yengil glow (reflow'siz, faqat rAF + GPU transform)
  const handleRailPointerEnter = useCallback(() => {
    if (dragStateRef.current.pointerId !== null) return;
    measureMetrics();
  }, [measureMetrics]);

  const handleRailPointerMove = useCallback(
    (e) => {
      if (dragStateRef.current.pointerId !== null) return;
      pendingHoverRef.current = { clientX: e.clientX, clientY: e.clientY };
      if (!hoverRafRef.current) {
        hoverRafRef.current = requestAnimationFrame(() => {
          hoverRafRef.current = null;
          const pt = pendingHoverRef.current;
          if (!pt || dragStateRef.current.pointerId !== null) return;
          const mData = metricsRef.current;
          const lx = (pt.clientX - mData.navLeft) * mData.innerScaleX;
          const ly = (pt.clientY - mData.navTop) * mData.innerScaleY;
          moveGlow(lx, ly, true);
        });
      }
    },
    [moveGlow]
  );

  const handleRailPointerLeave = useCallback(() => {
    if (dragStateRef.current.pointerId !== null) return;
    if (hoverRafRef.current) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    pendingHoverRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, []);

  const handleTabPointerDown = useCallback(
    (idx, e) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (dragStateRef.current.pointerId !== null) return;
      e.preventDefault();

      clearTimeout(finishTimerRef.current);
      const data = measureMetrics() || metricsRef.current;
      const localX = (e.clientX - data.navLeft) * data.innerScaleX;
      const localY = (e.clientY - data.navTop) * data.innerScaleY;
      const tabsY = (e.clientY - data.tabsTop) * data.scaleY;

      dragStateRef.current = {
        pointerId: e.pointerId,
        pressX: e.clientX,
        pressY: e.clientY,
        lastLocalY: tabsY,
        targetIndex: idx,
        dragging: false,
      };

      indicatorRef.current?.classList.add('interacting');
      railWrapRef.current?.classList.add('engaged');
      moveGlow(localX, localY, true);
      snapToIndex(idx, true, PRESS_SCALE);

      const flushMove = () => {
        rafRef.current = null;
        const move = pendingMoveRef.current;
        const state = dragStateRef.current;
        if (!move || state.pointerId === null) return;

        const mData = metricsRef.current;
        const curLocalX = (move.clientX - mData.navLeft) * mData.innerScaleX;
        const curLocalY = (move.clientY - mData.navTop) * mData.innerScaleY;
        const curTabsY = (move.clientY - mData.tabsTop) * mData.scaleY;

        if (!state.dragging) {
          const dx = Math.abs(move.clientX - state.pressX);
          const dy = Math.abs(move.clientY - state.pressY);
          if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
            state.dragging = true;
            tabsRef.current?.classList.add('dragging');
          }
        }

        moveGlow(curLocalX, curLocalY, true);

        if (state.dragging) {
          const h = mData.items[activeIndexRef.current]?.height || mData.items[0]?.height || 0;
          const y = clamp(curTabsY - h / 2, -OVERSHOOT, mData.tabsHeight - h + OVERSHOOT);
          const vy = curTabsY - state.lastLocalY;
          state.lastLocalY = curTabsY;

          // Vertikal suyuqlik cho'zilishi
          const stretch = clamp(Math.abs(vy) * 0.004, 0, 0.06);
          applyIndicatorTransform(
            y,
            PRESS_SCALE - stretch * 0.55,
            PRESS_SCALE + stretch,
            false
          );

          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < mData.items.length; i++) {
            const d = Math.abs(curTabsY - mData.items[i].center);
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
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = setTimeout(() => {
          indicatorRef.current?.classList.remove('interacting');
          railWrapRef.current?.classList.remove('engaged');
        }, 180);
      };

      const onPointerUp = (ev) => {
        const state = dragStateRef.current;
        if (ev.pointerId !== state.pointerId) return;
        clearListeners();

        const targetIdx = state.targetIndex;
        state.pointerId = null;
        state.dragging = false;

        tabsRef.current?.classList.remove('dragging');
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

        tabsRef.current?.classList.remove('dragging');
        snapToIndex(activeIndexRef.current, true, 1);
        settleDown();
        if (glowRef.current) glowRef.current.style.opacity = '0';
      };

      pointerCleanupRef.current = clearListeners;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
    },
    [applyIndicatorTransform, handleNavigate, measureMetrics, moveGlow, snapToIndex]
  );

  return (
    <div className="w-[100px] shrink-0 h-full p-2.5 select-none">
      <div ref={railWrapRef} data-radius="28" className="lg-rail">
        <div
          ref={railInnerRef}
          onPointerEnter={handleRailPointerEnter}
          onPointerMove={handleRailPointerMove}
          onPointerLeave={handleRailPointerLeave}
          className="lg-rail-inner"
        >
          <div className="lg-rail-glow-clip" aria-hidden="true">
            <div ref={glowRef} className="lg-rail-glow" />
          </div>

          <div ref={tabsRef} className="lg-rail-tabs">
            <div
              ref={indicatorRef}
              data-radius="22"
              className="lg-rail-indicator"
              aria-hidden="true"
            />

            {TABS.map(({ id, path, label, Icon }, idx) => {
              const isActive = activeTab === id;
              const showBadge = id === 'chats' && totalUnread > 0;
              const tabLabel = t(`nav.${id}`) || label;

              return (
                <button
                  key={id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  onPointerDown={(e) => handleTabPointerDown(idx, e)}
                  onClick={(e) => {
                    if (e.detail === 0) handleNavigate(path);
                  }}
                  title={tabLabel}
                  aria-label={tabLabel}
                  className="relative z-10 w-full flex flex-col items-center justify-center py-2.5 rounded-[22px] cursor-pointer outline-none bg-transparent border-0 group"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <m.div
                    animate={{
                      scale: isActive ? 1.05 : 0.98,
                      y: isActive ? -0.5 : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                    className="flex flex-col items-center justify-center gap-1 pointer-events-none"
                  >
                    <div className="relative transition-transform duration-150 group-hover:scale-[1.06] group-active:scale-[0.94]">
                      <Icon
                        size={21}
                        strokeWidth={isActive ? 2.5 : 1.9}
                        className={`transition-colors duration-150 ${
                          isActive
                            ? 'text-[var(--accent)] drop-shadow-[0_2px_8px_rgba(var(--accent-rgb,10,132,255),0.45)]'
                            : 'text-neutral-700 dark:text-white/75 group-hover:text-neutral-950 dark:group-hover:text-white'
                        }`}
                      />
                      {showBadge && (
                        <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-gradient-to-tr from-red-600 via-rose-500 to-pink-500 text-white text-[9.5px] font-extrabold flex items-center justify-center shadow-[0_3px_10px_rgba(239,68,68,0.6)] border border-white/60 dark:border-white/25">
                          {totalUnread > 99 ? '99+' : totalUnread}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-semibold tracking-tight transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--accent)] font-bold'
                          : 'text-neutral-700 dark:text-white/75 group-hover:text-neutral-950 dark:group-hover:text-white'
                      }`}
                    >
                      {tabLabel}
                    </span>
                  </m.div>
                </button>
              );
            })}
          </div>

          {/* Shaxsiy profil — bosilganda sozlamalar → profil sahifasiga olib boradi */}
          <m.button
            type="button"
            onClick={() => navigate('/settings')}
            whileTap={{ scale: 0.92 }}
            whileHover={{ scale: 1.05 }}
            title="Profilim"
            aria-label="Profilim"
            className="relative z-10 shrink-0 rounded-full outline-none ring-2 ring-transparent hover:ring-[var(--accent)]/40 transition-all"
          >
            <Avatar
              src={currentUser?.avatar_url}
              firstName={currentUser?.first_name}
              lastName={currentUser?.last_name}
              userId={currentUser?.id}
              size="md"
            />
          </m.button>
        </div>
      </div>
    </div>
  );
});

SideRail.displayName = 'SideRail';

export default SideRail;