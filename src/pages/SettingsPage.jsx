import React, { useRef, memo, useCallback } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m, useScroll, useTransform } from 'framer-motion';
import {
  User, ShieldCheck, Palette, Globe, Info, Bell, ChevronRight, LogOut, SlidersHorizontal
} from 'lucide-react';
import { selectUser } from '../redux/authSlice';
import { useAuth } from '../hooks/useAuth';
import { useIsDesktop } from '../hooks/useIsDesktop';
import MasterDetailShell from '../components/layout/MasterDetailShell';
import { useTranslation } from '../i18n';

import ProfileSettingsPage from '../components/settings/ProfileSettingsPage';
import SecurityPrivacyPage from '../components/settings/SecurityPrivacyPage';
import ThemeSettingsPage from '../components/settings/ThemeSettingsPage';
import LanguageSettingsPage from '../components/settings/LanguageSettingsPage';
import NotificationSettingsPage from '../components/settings/NotificationSettingsPage';
import AboutAppPage from '../components/settings/AboutAppPage';

const SECTIONS = [
  { path: 'profile', key: 'settings.profile', Icon: User, iconBg: 'bg-blue-500' },
  { path: 'security', key: 'settings.privacy', Icon: ShieldCheck, iconBg: 'bg-rose-500' },
  { path: 'notifications', key: 'settings.notifications', Icon: Bell, iconBg: 'bg-amber-500' },
  { path: 'theme', key: 'settings.theme', Icon: Palette, iconBg: 'bg-purple-500' },
  { path: 'language', key: 'settings.language', Icon: Globe, iconBg: 'bg-emerald-500' },
  { path: 'about', key: 'settings.about', Icon: Info, iconBg: 'bg-sky-500' },
];

const SectionCard = memo(({ path, label, Icon, iconBg, onClick, isActive = false }) => (
  <m.button
    whileTap={{ scale: 0.98 }}
    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
    onClick={() => onClick(path)}
    className={`w-full flex items-center gap-3.5 p-3.5 rounded-[22px]
               backdrop-blur-xl transform-gpu will-change-transform translate-z-0
               border shadow-[0_4px_15px_rgba(0,0,0,0.02)]
               dark:shadow-[0_4px_15px_rgba(0,0,0,0.25)]
               transition-all duration-200 group outline-none ${
                 isActive
                   ? 'bg-[var(--accent)]/10 dark:bg-[var(--accent)]/15 border-[var(--accent)]/30'
                   : 'bg-white/70 dark:bg-[#1c1c1e]/70 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-[#2c2c2e]'
               }`}
  >
    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg} text-white shadow-sm transform-gpu`}>
      <Icon size={19} strokeWidth={2.2} />
    </div>

    <span className={`flex-1 text-left text-[15px] font-semibold tracking-tight ${isActive ? 'text-[var(--accent)]' : 'text-neutral-900 dark:text-neutral-100'}`}>
      {label}
    </span>

    <ChevronRight size={18} className={`transition-transform transform-gpu ${isActive ? 'text-[var(--accent)]' : 'text-neutral-400 dark:text-neutral-500 group-hover:translate-x-0.5'}`} />
  </m.button>
));

const SettingsHome = ({ activeSection = null }) => {
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);
  const { logout } = useAuth();
  const { t } = useTranslation();
  const containerRef = useRef(null);

  const { scrollY } = useScroll({ container: containerRef });

  const headerHeight = useTransform(scrollY, [0, 110], [210, 80]);
  const avatarScale = useTransform(scrollY, [0, 110], [1, 0.6]);
  const avatarY = useTransform(scrollY, [0, 110], [0, -6]);

  const nameY = useTransform(scrollY, [0, 110], [0, -14]);
  const nameScale = useTransform(scrollY, [0, 110], [1, 0.9]);

  const subTitleOpacity = useTransform(scrollY, [0, 40], [1, 0]);
  const subTitleY = useTransform(scrollY, [0, 40], [0, -8]);

  const handleNavigate = useCallback((path) => {
    navigate(`/settings/${path}`);
  }, [navigate]);

  const fullName = `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim() || 'Foydalanuvchi';
  const userInitials = (currentUser?.first_name?.[0] || 'U') + (currentUser?.last_name?.[0] || '');

  return (
    <div 
      ref={containerRef}
      className="flex-1 overflow-y-auto custom-scrollbar bg-[#f2f2f7] dark:bg-black 
                 transition-colors duration-300 relative h-full select-none
                 will-change-scroll transform-gpu overscroll-y-contain pb-[calc(7rem+env(safe-area-inset-bottom))]"
    >
      {/* Header section with full-width smooth blur sink effect */}
      <m.div 
        style={{ height: headerHeight+10 }}
        className="sticky top-0 z-30 w-full overflow-hidden backdrop-blur-2xl bg-white/40 dark:bg-black/40
                   border-b border-black/5 dark:border-white/10
                   shadow-sm transform-gpu will-change-[height,transform] translate-z-0"
      >
        {/* Full-width Blurred Background Image */}
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
          {currentUser?.avatar_url ? (
            <img 
              src={currentUser.avatar_url} 
              alt="" 
              className="w-full h-full object-cover scale-125 filter blur-2xl opacity-40 dark:opacity-25 transform-gpu"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-600/30 via-indigo-600/20 to-purple-600/30 blur-2xl" />
          )}
          {/* Gradient fade layer sinking into background */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#f2f2f7]/60 dark:via-black/60 to-[#f2f2f7] dark:to-black" />
        </div>

        <div className="relative z-10 w-full max-w-xl mx-auto flex flex-col items-center justify-center h-full px-4 text-center">
          <m.div 
            style={{ scale: avatarScale, y: avatarY }}
            className="relative shrink-0 flex justify-center items-center origin-center cursor-pointer transform-gpu will-change-transform"
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            onClick={() => handleNavigate('profile')}
          >
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-full p-1 bg-gradient-to-b from-white/80 via-white/30 to-transparent dark:from-white/20 dark:via-white/5 dark:to-transparent shadow-xl backdrop-blur-md">
              <div className="w-full h-full rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 border border-black/10 dark:border-white/20 relative flex items-center justify-center shadow-inner">
                {currentUser?.avatar_url ? (
                  <img 
                    src={currentUser.avatar_url} 
                    alt={fullName} 
                    decoding="async"
                    loading="eager"
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 flex items-center justify-center text-white font-bold text-2xl tracking-wider">
                    {userInitials}
                  </div>
                )}
              </div>
            </div>
          </m.div>

          <m.div 
            style={{ y: nameY, scale: nameScale }}
            className="flex flex-col items-center justify-center text-center mt-2 origin-center pointer-events-none transform-gpu will-change-transform"
          >
            <h1 className="text-[19px] sm:text-[21px] font-extrabold text-neutral-900 dark:text-white tracking-tight leading-snug drop-shadow-sm">
              {fullName}
            </h1>

            <m.p 
              style={{ opacity: subTitleOpacity, y: subTitleY }}
              className="text-[13px] font-medium text-neutral-500 dark:text-neutral-400 mt-0.5 transform-gpu will-change-[opacity,transform]"
            >
              @{currentUser?.username || 'username'}
            </m.p>
          </m.div>
        </div>
      </m.div>

      {/* Main Content List - Pastki qism xavfsiz bo'lishi uchun pb-36 va safe-area qo'shildi */}
      <div className="px-4 pt-6 space-y-2.5 pb-36 sm:pb-28 max-w-xl mx-auto relative z-10 transform-gpu">
        {SECTIONS.map((section) => (
          <SectionCard
            key={section.path}
            path={section.path}
            label={t(section.key)}
            Icon={section.Icon}
            iconBg={section.iconBg}
            isActive={activeSection === section.path}
            onClick={handleNavigate}
          />
        ))}

        <m.button
          whileTap={{ scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          onClick={logout}
          className="w-full flex items-center gap-3.5 p-3.5 rounded-[22px]
                     bg-white/70 dark:bg-[#1c1c1e]/70
                     backdrop-blur-xl transform-gpu will-change-transform translate-z-0
                     border border-black/5 dark:border-white/10
                     shadow-[0_4px_15px_rgba(0,0,0,0.02)]
                     dark:shadow-[0_4px_15px_rgba(0,0,0,0.25)]
                     hover:bg-red-50 dark:hover:bg-red-950/20
                     transition-all duration-200 mt-5 group outline-none"
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-red-500 text-white shadow-sm transform-gpu">
            <LogOut size={19} strokeWidth={2.2} />
          </div>
          <span className="flex-1 text-left text-[15px] font-semibold text-red-600 dark:text-red-400 tracking-tight">
            {t('settings.logout')}
          </span>
        </m.button>
      </div>
    </div>
  );
};

const SettingsDetailEmptyState = () => (
  <div className="flex flex-col items-center justify-center h-full w-full bg-slate-50/60 dark:bg-[#09090b] select-none px-8">
    <div className="w-20 h-20 rounded-[28px] bg-white/70 dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.08] backdrop-blur-2xl flex items-center justify-center mb-5">
      <SlidersHorizontal size={32} strokeWidth={1.75} className="text-[var(--accent)]" />
    </div>
    <p className="text-[17px] font-semibold text-neutral-800 dark:text-white/90">Bo'limni tanlang</p>
    <p className="text-[13.5px] text-neutral-400 dark:text-white/40 mt-1.5 text-center leading-relaxed">
      Sozlamalarni ko'rish uchun chapdagi ro'yxatdan bir bo'limni tanlang.
    </p>
  </div>
);

// Mobil qurilmalarda ichki sahifalarni z-index 60 bilan BottomNav ustiga yopish uchun konteyner
const MobileSubPageWrapper = ({ children }) => (
  <div className="fixed inset-0 z-[60] bg-[#f2f2f7] dark:bg-black overflow-y-auto overscroll-y-contain w-full h-full pb-[calc(2rem+env(safe-area-inset-bottom))]">
    {children}
  </div>
);

const SettingsPage = () => {
  const isDesktop = useIsDesktop();
  const location = useLocation();

  const activeSection = location.pathname.replace(/^\/settings\/?/, '').split('/')[0] || null;

  if (isDesktop) {
    return (
      <MasterDetailShell
        master={<SettingsHome activeSection={activeSection} />}
        detail={
          <Routes>
            <Route path="profile" element={<ProfileSettingsPage />} />
            <Route path="security" element={<SecurityPrivacyPage />} />
            <Route path="notifications" element={<NotificationSettingsPage />} />
            <Route path="theme" element={<ThemeSettingsPage />} />
            <Route path="language" element={<LanguageSettingsPage />} />
            <Route path="about" element={<AboutAppPage />} />
          </Routes>
        }
        hasDetail={Boolean(activeSection)}
        emptyDetail={<SettingsDetailEmptyState />}
        masterWidth={340}
      />
    );
  }

  return (
    <Routes>
      <Route index element={<SettingsHome />} />
      <Route path="profile" element={<MobileSubPageWrapper><ProfileSettingsPage /></MobileSubPageWrapper>} />
      <Route path="security" element={<MobileSubPageWrapper><SecurityPrivacyPage /></MobileSubPageWrapper>} />
      <Route path="notifications" element={<MobileSubPageWrapper><NotificationSettingsPage /></MobileSubPageWrapper>} />
      <Route path="theme" element={<MobileSubPageWrapper><ThemeSettingsPage /></MobileSubPageWrapper>} />
      <Route path="language" element={<MobileSubPageWrapper><LanguageSettingsPage /></MobileSubPageWrapper>} />
      <Route path="about" element={<MobileSubPageWrapper><AboutAppPage /></MobileSubPageWrapper>} />
    </Routes>
  );
};

export default SettingsPage;