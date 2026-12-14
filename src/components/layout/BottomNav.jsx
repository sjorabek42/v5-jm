import React, { memo, useCallback, useMemo } from 'react';
import { m } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector as useReduxSelector } from 'react-redux';
import { selectTotalUnreadAcrossGroups } from '../../redux/groupSlice';
import { NAV_TABS as TABS } from '../../config/navTabs';
import { useTranslation } from '../../i18n';

const BottomNav = memo(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const totalUnread = useReduxSelector(selectTotalUnreadAcrossGroups);
  const { t } = useTranslation();

  // Settings ichidagi birorta ost-sahifada bo'lsa (/settings/profile, /settings/security, ...), BottomNav ko'rinmaydi
  const isSettingsSubPage = useMemo(() => {
    const cleanPath = location.pathname.replace(/\/$/, '');
    return cleanPath.startsWith('/settings/') && cleanPath !== '/settings';
  }, [location.pathname]);

  const activeTab = useMemo(() => {
    return TABS.find((t) => location.pathname.startsWith(t.path))?.id || 'chats';
  }, [location.pathname]);

  const handleNavigate = useCallback(
    (path) => {
      if (location.pathname !== path) {
        navigate(path);
      }
    },
    [navigate, location.pathname]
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
        initial={{ y: 40, opacity: 0, scale: 0.92 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="pointer-events-auto relative w-full max-w-sm rounded-[32px] p-1.5 flex items-center justify-between glass-liquid will-change-transform"
      >
        {TABS.map(({ id, path, label, Icon }) => {
          const isActive = activeTab === id;
          const showBadge = id === 'chats' && totalUnread > 0;
          const tabLabel = t(`nav.${id}`) || label;

          return (
            <m.button
              key={id}
              onClick={() => handleNavigate(path)}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className="relative flex-1 flex flex-col items-center justify-center py-2 rounded-[26px] cursor-pointer outline-none group"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              {isActive && (
                <m.div
                  layoutId="active-liquid-pill"
                  className="absolute inset-0 rounded-[26px] bg-white/75 dark:bg-white/14 border border-white/80 dark:border-white/20 shadow-sm"
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 30,
                  }}
                />
              )}

              <m.div
                animate={{
                  scale: isActive ? 1.12 : 0.98,
                  y: isActive ? -1 : 0
                }}
                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                className="relative z-10 flex flex-col items-center gap-0.5 pointer-events-none"
              >
                <div className="relative">
                  <Icon
                    size={22}
                    strokeWidth={isActive ? 2.5 : 1.9}
                    className={`transition-all duration-300 ${
                      isActive
                        ? 'text-[var(--accent)] drop-shadow-[0_3px_10px_rgba(var(--accent-rgb,59,130,246),0.5)]'
                        : 'text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-white'
                    }`}
                  />

                  {showBadge && (
                    <m.span
                      initial={{ scale: 0, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      whileTap={{ scale: 1.2 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                      className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full
                                 bg-gradient-to-tr from-red-600 via-rose-500 to-pink-500 text-white
                                 text-[10px] font-extrabold flex items-center justify-center
                                 shadow-[0_3px_10px_rgba(239,68,68,0.6)] border border-white/60 dark:border-black/50"
                    >
                      {totalUnread > 99 ? '99+' : totalUnread}
                    </m.span>
                  )}
                </div>

                <span
                  className={`text-[10.5px] font-semibold tracking-tight transition-colors duration-200 ${
                    isActive
                      ? 'text-[var(--accent)] font-bold'
                      : 'text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-800 dark:group-hover:text-neutral-200'
                  }`}
                >
                  {tabLabel}
                </span>
              </m.div>
            </m.button>
          );
        })}
      </m.nav>
    </div>
  );
});

BottomNav.displayName = 'BottomNav';

export default BottomNav;