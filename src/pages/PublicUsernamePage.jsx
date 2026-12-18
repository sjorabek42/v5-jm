import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m } from 'framer-motion';
import { Users, Radio, AtSign, Lock, LogIn } from 'lucide-react';
import { supabase } from '../config/supabaseClient';
import { selectIsAuthenticated, selectIsInitialized } from '../redux/authSlice';
import { useTranslation } from '../i18n';
import Loader from '../components/ui/Loader';
import ContactProfileModal from '../components/contacts/ContactProfileModal';
import NotFound from './NotFound';

const RESERVED_PATHS = new Set([
  'login',
  'signup',
  'forgotpassword',
  'chats',
  'chat',
  'contacts',
  'settings',
  'profile',
]);

const PublicUsernamePage = () => {
  const { username: rawUsername } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isAuth = useSelector(selectIsAuthenticated);
  const isInit = useSelector(selectIsInitialized);

  const cleanUsername = (rawUsername || '').replace(/^@/, '').trim();
  const [loading, setLoading] = useState(true);
  const [foundUser, setFoundUser] = useState(null);
  const [foundGroup, setFoundGroup] = useState(null);

  useEffect(() => {
    if (!isInit) return;

    if (!cleanUsername || RESERVED_PATHS.has(cleanUsername.toLowerCase())) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const lookup = async () => {
      setLoading(true);
      try {
        // 1. Try public RPC if available (works even when logged out under strict RLS)
        const { data: rpcData, error: rpcErr } = await supabase.rpc('lookup_public_username', {
          p_username: cleanUsername,
        });

        if (!cancelled && !rpcErr && rpcData) {
          const item = Array.isArray(rpcData) ? rpcData[0] : rpcData;
          if (item?.entity_type === 'user') {
            if (isAuth) {
              navigate(`/profile/${item.id}`, { replace: true });
              return;
            }
            setFoundUser(item);
            setFoundGroup(null);
            setLoading(false);
            return;
          }
          if (item?.entity_type === 'group') {
            if (isAuth) {
              navigate(`/chat/${item.id}`, { replace: true });
              return;
            }
            setFoundGroup(item);
            setFoundUser(null);
            setLoading(false);
            return;
          }
        }

        // 2. Fallback direct query on profiles & groups
        const [userRes, groupRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, username, first_name, last_name, avatar_url, bio')
            .ilike('username', cleanUsername)
            .maybeSingle(),
          supabase
            .from('groups')
            .select('id, username, name, description, avatar_url, type, is_public')
            .ilike('username', cleanUsername)
            .maybeSingle(),
        ]);

        if (cancelled) return;

        if (userRes.data) {
          if (isAuth) {
            navigate(`/profile/${userRes.data.id}`, { replace: true });
            return;
          }
          setFoundUser(userRes.data);
          setFoundGroup(null);
        } else if (groupRes.data) {
          if (isAuth) {
            navigate(`/chat/${groupRes.data.id}`, { replace: true });
            return;
          }
          setFoundGroup(groupRes.data);
          setFoundUser(null);
        } else {
          setFoundUser(null);
          setFoundGroup(null);
        }
      } catch {
        if (!cancelled) {
          setFoundUser(null);
          setFoundGroup(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    lookup();
    return () => {
      cancelled = true;
    };
  }, [cleanUsername, isAuth, isInit, navigate]);

  if (!isInit || loading) {
    return (
      <div className="w-full h-[100dvh] flex items-center justify-center bg-white dark:bg-black">
        <Loader />
      </div>
    );
  }

  if (!foundUser && !foundGroup) {
    return <NotFound />;
  }

  // Login qilmagan foydalanuvchi uchun ham o'zimizning ContactProfileModal (readOnly)
  if (foundUser) {
    return (
      <div className="w-full h-[100dvh] bg-neutral-100 dark:bg-black">
        <ContactProfileModal
          isOpen={true}
          contact={foundUser}
          userId={foundUser.id}
          readOnly={!isAuth}
          onClose={() => navigate(isAuth ? '/chats' : '/login', { replace: true })}
        />
      </div>
    );
  }

  // Unauthenticated read-only preview (cannot message, call, or join)
  const displayName = foundUser
    ? `${foundUser.first_name || ''} ${foundUser.last_name || ''}`.trim() || foundUser.username
    : foundGroup?.name || foundGroup?.username;
  const avatarUrl = foundUser?.avatar_url || foundGroup?.avatar_url;
  const bioOrDesc = foundUser?.bio || foundGroup?.description;
  const isChannel = foundGroup?.type === 'channel';

  return (
    <div className="w-full h-[100dvh] flex items-center justify-center p-5 bg-neutral-100 dark:bg-black">
      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="w-full max-w-sm rounded-[32px] glass-liquid-thick p-6 text-center border border-white/30 dark:border-white/12 shadow-2xl"
      >
        <div className="w-24 h-24 mx-auto rounded-full bg-[var(--accent)]/15 border border-white/30 overflow-hidden flex items-center justify-center shadow-lg">
          {avatarUrl ? (
            <img src={avatarUrl} alt={displayName} className="w-full h-full object-cover" />
          ) : foundGroup ? (
            isChannel ? <Radio size={34} className="text-[var(--accent)]" /> : <Users size={34} className="text-[var(--accent)]" />
          ) : (
            <span className="text-3xl font-bold text-[var(--accent)]">
              {(displayName || 'U').charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <h1 className="mt-4 text-xl font-bold text-neutral-900 dark:text-white truncate">
          {displayName}
        </h1>
        <p className="mt-1 text-xs font-semibold text-[var(--accent)] flex items-center justify-center gap-1">
          <AtSign size={12} />
          <span>{cleanUsername}</span>
        </p>

        {bioOrDesc && (
          <p className="mt-3 text-sm text-neutral-600 dark:text-white/70 leading-relaxed line-clamp-4">
            {bioOrDesc}
          </p>
        )}

        <div className="mt-5 p-3 rounded-2xl glass-liquid-card border border-black/5 dark:border-white/10 flex items-center justify-center gap-2 text-xs text-neutral-500 dark:text-white/55">
          <Lock size={14} />
          <span>Ma'lumotlarni ko'rish uchun tizimga kiring</span>
        </div>

        <m.button
          whileTap={{ scale: 0.96 }}
          onClick={() => navigate('/login')}
          className="mt-4 w-full py-3.5 rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[var(--accent)]/25"
        >
          <LogIn size={17} />
          <span>{t('public.login_btn')}</span>
        </m.button>
      </m.div>
    </div>
  );
};

export default PublicUsernamePage;
