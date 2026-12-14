import React, { memo, useCallback, useMemo } from 'react';
import { m } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectTotalUnreadAcrossGroups } from '../../redux/groupSlice';
import { selectUser } from '../../redux/authSlice';
import { NAV_TABS as TABS } from '../../config/navTabs';
import Avatar from '../ui/Avatar';
import { useTranslation } from '../../i18n';

/**
 * BottomNav'ning desktop hamkasbi — bir xil TABS ro'yxati, bir xil "liquid
 * glass" tili (shaffof shisha, faol tab uchun refraktiv lens effekti),
 * lekin Telegram Desktop kabi vertikal, doimiy chap panel sifatida.
 */
const SideRail = memo(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const totalUnread = useSelector(selectTotalUnreadAcrossGroups);
  const currentUser = useSelector(selectUser);
  const { t } = useTranslation();

  const activeTab = useMemo(() => {
    return TABS.find((t) => location.pathname.startsWith(t.path))?.id || 'chats';
  }, [location.pathname]);

  const handleNavigate = useCallback(
    (path) => {
      if (!location.pathname.startsWith(path)) navigate(path);
    },
    [navigate, location.pathname]
  );

  return (
    <div className="w-[100px] shrink-0 h-full flex flex-col items-center justify-between py-4 bg-white/60 dark:bg-[#0a0a0c]/60 backdrop-blur-2xl backdrop-saturate-150 border-r border-black/[0.06] dark:border-white/[0.08]">
      <div className="flex flex-col items-center gap-2 w-full px-2.5">
        {TABS.map(({ id, path, label, Icon }) => {
          const isActive = activeTab === id;
          const showBadge = id === 'chats' && totalUnread > 0;
          const tabLabel = t(`nav.${id}`) || label;

          return (
            <m.button
              key={id}
              onClick={() => handleNavigate(path)}
              whileTap={{ scale: 0.92 }}
              whileHover={{ scale: 1.04 }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              title={tabLabel}
              aria-label={tabLabel}
              className="relative w-full flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl cursor-pointer outline-none group"
            >
              {isActive && (
                <m.div
                  layoutId="active-liquid-pill-desktop"
                  className="absolute inset-0 rounded-2xl bg-white/80 dark:bg-white/10 border border-white/80 dark:border-white/10
                             shadow-[0_10px_28px_rgba(0,0,0,0.1),inset_0_1.5px_2px_rgba(255,255,255,0.9)]
                             dark:shadow-[0_12px_30px_rgba(0,0,0,0.5),inset_0_1px_1.5px_rgba(255,255,255,0.15)]
                             backdrop-blur-xl"
                  transition={{ type: 'spring', stiffness: 380, damping: 26, mass: 0.8 }}
                />
              )}

              <div className="relative z-10">
                <Icon
                  size={21}
                  strokeWidth={isActive ? 2.5 : 1.9}
                  className={`transition-all duration-300 ${
                    isActive
                      ? 'text-[var(--accent)] drop-shadow-[0_3px_10px_rgba(var(--accent-rgb,10,132,255),0.5)]'
                      : 'text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-white'
                  }`}
                />
                {showBadge && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-gradient-to-tr from-red-600 via-rose-500 to-pink-500 text-white text-[9.5px] font-extrabold flex items-center justify-center shadow-[0_3px_10px_rgba(239,68,68,0.6)] border border-white/60 dark:border-black/50">
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </span>
                )}
              </div>
              <span
                className={`relative z-10 text-[10px] font-semibold tracking-tight transition-colors duration-200 ${
                  isActive ? 'text-[var(--accent)] font-bold' : 'text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-800 dark:group-hover:text-neutral-200'
                }`}
              >
                {tabLabel}
              </span>
            </m.button>
          );
        })}
      </div>

      {/* Shaxsiy profil — bosilganda sozlamalar → profil sahifasiga olib boradi */}
      <m.button
        onClick={() => navigate('/settings/profile')}
        whileTap={{ scale: 0.92 }}
        whileHover={{ scale: 1.05 }}
        title="Profilim"
        aria-label="Profilim"
        className="shrink-0 mb-1 rounded-full outline-none ring-2 ring-transparent hover:ring-[var(--accent)]/40 transition-all"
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
  );
});

SideRail.displayName = 'SideRail';

export default SideRail;
