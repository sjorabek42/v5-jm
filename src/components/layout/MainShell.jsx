import React, { memo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import BottomNav from './BottomNav';
import SideRail from './SideRail';
import MiniPlayerBar from '../chat/MiniPlayerBar';
import { useIsDesktop } from '../../hooks/useIsDesktop';

const MainShell = memo(() => {
  const isDesktop = useIsDesktop();
  const location = useLocation();
  const isFullscreenChat = location.pathname.startsWith('/chat/') || location.pathname.startsWith('/profile/');

  if (isDesktop) {
    return (
      <div className="w-full h-[100dvh] flex flex-row bg-white dark:bg-black transition-colors duration-300 overflow-hidden relative">
        <SideRail />
        <main className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative">
          <Outlet />
        </main>
        <MiniPlayerBar />
      </div>
    );
  }

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-white dark:bg-black transition-colors duration-300 overflow-hidden overscroll-none relative">
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
        <Outlet />
      </main>
      <MiniPlayerBar />
      {!isFullscreenChat && <BottomNav />}
    </div>
  );
});

MainShell.displayName = 'MainShell';

export default MainShell;
