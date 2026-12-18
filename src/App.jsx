import React, { useEffect, useState, Suspense, lazy, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m, LazyMotion, domMax, AnimatePresence } from 'framer-motion';

import { supabase } from './config/supabaseClient';
import { selectIsAuthenticated, selectIsInitialized, selectUser } from './redux/authSlice';
import { selectAllGroups, selectTotalUnreadAcrossGroups } from './redux/groupSlice';
import { useAuth } from './hooks/useAuth';
import { useDocumentTitle } from './hooks/useDocumentTitle';
import { showToast, playReceiveSound, triggerHaptic } from './utils/notificationManager';
import { subscribeToWebPush } from './lib/getStream';
import { useTranslation } from './i18n';

import Loader from './components/ui/Loader';
import PasscodeScreen from './components/ui/PasscodeScreen';
import { DynamicIslandToaster } from './components/ui/DynamicIslandToaster';
import InstallOverlay from './components/ui/InstallOverlay';
import MainShell from './components/layout/MainShell';
import ChatsShell from './components/layout/ChatsShell';
import AnimatedPage from './components/ui/AnimatedPage';
import ConnectionBanner from './components/ui/ConnectionBanner';
import ShareTargetModal from './components/chat/ShareTargetModal';

const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const ForgotPassword = lazy(() => import('./components/auth/ForgotPassword'));
const ContactsPage = lazy(() => import('./pages/ContactsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const PublicUsernamePage = lazy(() => import('./pages/PublicUsernamePage'));
const NotFound = lazy(() => import('./pages/NotFound'));
const GlobalCallLayer = lazy(() => import('./components/call/GlobalCallLayer'));
const GlobalMediaBar = lazy(() => import('./components/audio/GlobalMediaBar'));
const ChatPage = lazy(() => import('./pages/ChatPage'));

const AppLockWrapper = ({ children }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isInit = useSelector(selectIsInitialized);
  const currentUser = useSelector(selectUser);
  const totalUnread = useSelector(selectTotalUnreadAcrossGroups);

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [sharedPayload, setSharedPayload] = useState(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const savedMode = localStorage.getItem('app_theme') || 'dark';
    if (savedMode === 'system') {
      const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', isDark);
    } else {
      document.documentElement.classList.toggle('dark', savedMode === 'dark');
    }

    const accentType = localStorage.getItem('app_accent_type') || 'solid';
    const accentKey = localStorage.getItem('app_accent_key') || 'blue';
    const customSolid = localStorage.getItem('app_custom_solid') || '#0a84ff';
    const customGrad1 = localStorage.getItem('app_custom_grad1') || '#ec4899';
    const customGrad2 = localStorage.getItem('app_custom_grad2') || '#8b5cf6';

    const SOLID_PRESETS = {
      blue: '#0a84ff',
      purple: '#8b5cf6',
      emerald: '#10b981',
      red: '#ef4444',
      orange: '#f97316',
      pink: '#ec4899',
      cyan: '#06b6d4',
      graphite: '#64748b',
    };

    const GRADIENT_PRESETS = {
      sunset: { primary: '#ff7e5f', gradient: 'linear-gradient(135deg, #ff7e5f, #feb47b)' },
      ocean: { primary: '#2b5876', gradient: 'linear-gradient(135deg, #2b5876, #4e4376)' },
      aurora: { primary: '#00c6ff', gradient: 'linear-gradient(135deg, #00c6ff, #0072ff)' },
      cyberpunk: { primary: '#ff007f', gradient: 'linear-gradient(135deg, #ff007f, #7928ca)' },
      'emerald-glow': { primary: '#11998e', gradient: 'linear-gradient(135deg, #11998e, #38ef7d)' },
      'rose-gold': { primary: '#f43f5e', gradient: 'linear-gradient(135deg, #f43f5e, #fb7185)' },
    };

    let primary = '#0a84ff';
    let gradient = '#0a84ff';

    if (accentType === 'solid') {
      primary = SOLID_PRESETS[accentKey] || '#0a84ff';
      gradient = primary;
    } else if (accentType === 'gradient') {
      const found = GRADIENT_PRESETS[accentKey];
      if (found) {
        primary = found.primary;
        gradient = found.gradient;
      }
    } else if (accentType === 'custom-solid') {
      primary = customSolid;
      gradient = customSolid;
    } else if (accentType === 'custom-gradient') {
      primary = customGrad1;
      gradient = `linear-gradient(135deg, ${customGrad1}, ${customGrad2})`;
    }

    document.documentElement.style.setProperty('--accent', primary);
    document.documentElement.style.setProperty('--accent-gradient', gradient);

    const wallpaper = localStorage.getItem('app_wallpaper') || 'none';
    const WALLPAPERS = {
      none: 'none',
      dots: 'radial-gradient(rgba(150, 150, 150, 0.18) 1px, transparent 0) 0 0 / 16px 16px',
      grid: 'linear-gradient(rgba(150, 150, 150, 0.12) 1px, transparent 1px) 0 0 / 20px 20px, linear-gradient(90deg, rgba(150, 150, 150, 0.12) 1px, transparent 1px) 0 0 / 20px 20px',
      aura: 'radial-gradient(circle at 30% 30%, rgba(139, 92, 246, 0.12), transparent 50%), radial-gradient(circle at 70% 70%, rgba(16, 185, 129, 0.12), transparent 50%)',
      carbon: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.03) 0, rgba(0,0,0,0.03) 8px, transparent 0, transparent 16px)',
      waves: 'radial-gradient(ellipse at bottom left, rgba(14, 165, 233, 0.15), transparent 60%)',
      doodle: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140' fill='none' stroke='rgba(150, 150, 150, 0.28)' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 30l30-12-12 30-5-10-13-8z'/%3E%3Cpath d='M95 25a10 10 0 0 1 10 10c0 6-5 10-10 10h-2l-5 5v-5a10 10 0 0 1-3-20z'/%3E%3Cpath d='M30 90c-4-4-10 0-10 5 0 6 10 11 10 11s10-5 10-11c0-5-6-9-10-5z'/%3E%3Cpath d='M105 85l2 6 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1z'/%3E%3Cpath d='M65 55v18a5 5 0 1 1-4-4.8V55l12-4v15'/%3E%3Cpath d='M70 105a6 6 0 0 0 12 0h-12zM76 93c-5 0-8 3-8 7h16c0-4-3-7-8-7z'/%3E%3Cpath d='M65 20v6m-3-3h6'/%3E%3Cpath d='M20 120v6m-3-3h6'/%3E%3C/svg%3E") repeat center / 130px 130px`,
      geo: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80' fill='none' stroke='rgba(150, 150, 150, 0.22)' stroke-width='1.2'%3E%3Ccircle cx='40' cy='40' r='12'/%3E%3Cpath d='M0 40h80M40 0v80'/%3E%3Ccircle cx='0' cy='0' r='8'/%3E%3Ccircle cx='80' cy='0' r='8'/%3E%3Ccircle cx='0' cy='80' r='8'/%3E%3Ccircle cx='80' cy='80' r='8'/%3E%3C/svg%3E") repeat center / 70px 70px`,
      cats: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60' viewBox='0 0 60 60' fill='none' stroke='rgba(150, 150, 150, 0.25)' stroke-width='1.5'%3E%3Cpath d='M20 35c0 5 10 5 10 0M15 25l-5-8 8 3M35 25l5-8-8 3'/%3E%3Ccircle cx='25' cy='28' r='12'/%3E%3C/svg%3E") repeat center / 60px 60px`,
    };

    const wallpaperStyle =
      wallpaper.startsWith('http') || wallpaper.startsWith('data:')
        ? `url("${wallpaper}") center/cover no-repeat`
        : WALLPAPERS[wallpaper] || 'none';

    document.documentElement.style.setProperty('--chat-wallpaper', wallpaperStyle);
  }, []);

  const location = useLocation();
  useDocumentTitle(null, {
    unreadCount: currentUser ? totalUnread : 0,
    skip: location.pathname.startsWith('/chat/'),
  });

  useEffect(() => {
    const handleIncomingMessage = (data) => {
      if (!data || !data.type) return;
      switch (data.type) {
        case 'SHARE_TARGET_DATA':
          if (data.payload) {
            setSharedPayload(data.payload);
            setIsShareModalOpen(true);
          }
          break;
        case 'ACCEPT_CALL':
          window.dispatchEvent(new CustomEvent('sw:accept-call', { detail: data }));
          if (data.callId) navigate(`/chat/${data.groupId || data.callId}?call=true`);
          break;
        case 'DECLINE_CALL':
          window.dispatchEvent(new CustomEvent('sw:decline-call', { detail: data }));
          showToast(t('call.ended'), 'info');
          break;
        default:
          break;
      }
    };

    let shareChannel = null;
    if ('BroadcastChannel' in window) {
      shareChannel = new BroadcastChannel('pwa-share-target');
      shareChannel.onmessage = (event) => handleIncomingMessage(event.data);
    }

    const handleSWMessage = (event) => handleIncomingMessage(event.data);
    if (navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', handleSWMessage);
    }

    const checkSharedCache = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('shared') === 'true') {
        try {
          const cache = await caches.open('shared-payload-cache');
          const fileRes = await cache.match('/shared-file');
          const textRes = await cache.match('/shared-text');
          const payload = {};

          if (fileRes) {
            const blob = await fileRes.blob();
            const rawNameHeader = fileRes.headers.get('X-File-Name');
            const originalName = rawNameHeader
              ? decodeURIComponent(rawNameHeader)
              : `shared_file_${Date.now()}`;
            const contentType = fileRes.headers.get('Content-Type') || blob.type || '';
            payload.file = new File([blob], originalName, { type: contentType });
            await cache.delete('/shared-file');
          }
          if (textRes) {
            const textData = await textRes.json();
            payload.title = textData.title;
            payload.text = textData.text;
            payload.url = textData.url;
            await cache.delete('/shared-text');
          }

          if (payload.file || payload.text || payload.title || payload.url) {
            setSharedPayload(payload);
            setIsShareModalOpen(true);
          }
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error("Shared cache o'qishda xatolik:", err);
        }
      }
    };
    checkSharedCache();

    return () => {
      if (shareChannel) shareChannel.close();
      if (navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener('message', handleSWMessage);
      }
    };
  }, [navigate, t]);

  useEffect(() => {
    let dragCounter = 0;
    const handleDragEnter = (e) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer?.items?.length > 0) {
        setIsDragging(true);
      }
    };
    const handleDragLeave = (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDragging(false);
      }
    };
    const handleDragOver = (e) => e.preventDefault();
    const handleDrop = (e) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragging(false);

      if (e.dataTransfer?.files?.length > 0) {
        const droppedFile = e.dataTransfer.files[0];
        setSharedPayload({ file: droppedFile });
        setIsShareModalOpen(true);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  if (!isInit) return <Loader fullScreen={true} />;

  const hasPasscode = Boolean(currentUser?.app_passcode);
  const shouldShowLock = currentUser && hasPasscode && !isUnlocked;

  return (
    <div className="w-full h-full relative bg-white dark:bg-black transition-colors duration-300">
      <ConnectionBanner />
      <div className={`w-full h-full flex flex-col ${shouldShowLock ? 'pointer-events-none' : ''}`}>
        <Suspense fallback={children}>
          <GlobalCallLayer>{children}</GlobalCallLayer>
        </Suspense>
        <Suspense fallback={null}>
          <GlobalMediaBar />
        </Suspense>

        <ShareTargetModal
          isOpen={isShareModalOpen}
          onClose={() => {
            setIsShareModalOpen(false);
            setSharedPayload(null);
          }}
          payload={sharedPayload}
          currentUser={currentUser}
          onSuccess={(id) => {
            setIsShareModalOpen(false);
            setSharedPayload(null);
            navigate(`/chat/${id}`);
          }}
        />
      </div>

      <AnimatePresence>
        {isDragging && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999999] bg-[var(--accent)]/80 backdrop-blur-md flex flex-col items-center justify-center border-4 border-dashed border-white m-4 rounded-3xl"
          >
            <svg
              className="w-20 h-20 text-white mb-4 animate-bounce"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            <h2 className="text-2xl sm:text-3xl font-bold text-white text-center px-4">
              {t('chat.drop_file')}
            </h2>
            <p className="text-white/85 mt-2 text-sm text-center px-4">{t('chat.drop_file_sub')}</p>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shouldShowLock && (
          <m.div
            key="global-app-lock"
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="fixed inset-0 z-[999999] bg-white dark:bg-black transform-gpu"
          >
            <PasscodeScreen
              mode="verify"
              savedPasscode={currentUser.app_passcode}
              onSuccess={() => setIsUnlocked(true)}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ProtectedRoute = ({ children }) => {
  const isAuth = useSelector(selectIsAuthenticated);
  const isInit = useSelector(selectIsInitialized);
  if (!isInit) return null;
  if (!isAuth) return <Navigate to="/login" replace />;
  return children;
};

const PublicRoute = ({ children }) => {
  const isAuth = useSelector(selectIsAuthenticated);
  const isInit = useSelector(selectIsInitialized);
  if (!isInit) return null;
  if (isAuth) return <Navigate to="/chats" replace />;
  return children;
};

const AppRoutes = () => {
  useAuth();
  return (
    <AppLockWrapper>
      <div className="w-full h-[100dvh] bg-white dark:bg-black overflow-hidden relative">
        <Routes>
          <Route path="/" element={<Navigate to="/chats" replace />} />
          <Route
            path="/login"
            element={
              <PublicRoute>
                <AnimatedPage>
                  <Login />
                </AnimatedPage>
              </PublicRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicRoute>
                <AnimatedPage>
                  <Signup />
                </AnimatedPage>
              </PublicRoute>
            }
          />
          <Route
            path="/forgotpassword"
            element={
              <PublicRoute>
                <AnimatedPage>
                  <ForgotPassword />
                </AnimatedPage>
              </PublicRoute>
            }
          />
          <Route
            element={
              <ProtectedRoute>
                <MainShell />
              </ProtectedRoute>
            }
          >
            <Route element={<ChatsShell />}>
              <Route path="/chats" element={null} />
              <Route
                path="/chat/:groupId"
                element={
                  <ProtectedRoute>
                    <AnimatedPage>
                      <ChatPage />
                    </AnimatedPage>
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/profile/:userId" element={<AnimatedPage><UserProfilePage /></AnimatedPage>} />
            <Route path="/settings/*" element={<SettingsPage />} />
          </Route>
          <Route path="/:username" element={<AnimatedPage><PublicUsernamePage /></AnimatedPage>} />
          <Route
            path="*"
            element={
              <AnimatedPage>
                <NotFound />
              </AnimatedPage>
            }
          />
        </Routes>
      </div>
    </AppLockWrapper>
  );
};

const App = () => {
  const { t } = useTranslation();
  const isAuth = useSelector(selectIsAuthenticated);
  const currentUser = useSelector(selectUser);
  const groups = useSelector(selectAllGroups);
  const myGroupIdsRef = useRef(new Set());
  const seenMessageIdsRef = useRef(new Set());
  const pushSubscribedUserRef = useRef(null);

  // Keep group IDs synced in a ref so the global listener never misses newly created chats
  useEffect(() => {
    myGroupIdsRef.current = new Set((groups || []).map((g) => g.id));
  }, [groups]);

  useEffect(() => {
    if (!isAuth || !currentUser?.id) return;
    let isMounted = true;

    // Seed initial memberships in case Redux groups haven't loaded yet
    supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', currentUser.id)
      .then(({ data }) => {
        if (!isMounted || !data) return;
        data.forEach((m) => myGroupIdsRef.current.add(m.group_id));
      });

    const channel = supabase
      .channel(`global-user-messages-${currentUser.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new;
          if (!newMsg || newMsg.user_id === currentUser.id || newMsg.message_type === 'system') {
            return;
          }
          if (!myGroupIdsRef.current.has(newMsg.group_id)) {
            return;
          }
          if (seenMessageIdsRef.current.has(newMsg.id)) {
            return;
          }
          seenMessageIdsRef.current.add(newMsg.id);
          if (seenMessageIdsRef.current.size > 200) {
            const first = seenMessageIdsRef.current.values().next().value;
            seenMessageIdsRef.current.delete(first);
          }

          const currentPath = window.location.pathname;
          const isCurrentlyInThisChat = currentPath.includes(`/chat/${newMsg.group_id}`);

          let notificationBody = newMsg.content;
          if (!notificationBody) {
            if (newMsg.message_type === 'image') notificationBody = '📷 Rasm';
            else if (newMsg.message_type === 'voice') notificationBody = '🎙 Ovozli xabar';
            else if (newMsg.message_type === 'video' || newMsg.message_type === 'video_note')
              notificationBody = '📹 Video xabar';
            else notificationBody = '📁 Fayl';
          }

          if (!isCurrentlyInThisChat || document.hidden) {
            triggerHaptic('light');
            playReceiveSound();
            if (!isCurrentlyInThisChat) {
              showToast(`${t('chat.new_message')}: ${notificationBody}`, 'info');
            }
          }

          // Background tab Web Notification fallback
          if (
            document.hidden &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              const notif = new Notification('Jora Messenger', {
                body: notificationBody,
                icon: '/icon-192.png',
                tag: `msg-${newMsg.group_id}`,
                renotify: true,
              });
              notif.onclick = () => {
                window.focus();
                notif.close();
              };
            } catch {
              /* SW handles push on mobile */
            }
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [isAuth, currentUser?.id, t]);

  useEffect(() => {
    const userId = currentUser?.id || currentUser?.user?.id;
    if (!userId || pushSubscribedUserRef.current === userId) return;
    pushSubscribedUserRef.current = userId;
    subscribeToWebPush().catch((err) => {
      console.error('Push ulashda xatolik yuz berdi:', err);
    });
  }, [currentUser?.id, currentUser?.user?.id]);

  // Asosiy sahifa chunk'larini fonda oldindan yuklash (tablar orasida kechikishsiz o'tish)
  useEffect(() => {
    if (!isAuth) return undefined;
    const prefetch = () => {
      import('./pages/ChatPage');
      import('./pages/ContactsPage');
      import('./pages/SettingsPage');
      import('./pages/UserProfilePage');
    };
    const id =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(prefetch, { timeout: 1500 })
        : setTimeout(prefetch, 400);
    return () => {
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [isAuth]);

  return (
    <LazyMotion features={domMax} strict>
      <InstallOverlay />
      <Suspense fallback={<Loader fullScreen />}>
        <DynamicIslandToaster />
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </Suspense>
    </LazyMotion>
  );
};

export default App;
