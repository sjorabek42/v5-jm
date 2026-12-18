import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import { selectIsAuthenticated, selectIsInitialized } from '../redux/authSlice';
import { applyLiquidGlass } from '../utils/liquidGlass';
import LoginForm from '../components/auth/LoginForm';
import Loader from '../components/ui/Loader';

// ===========================================================================
// iOS LIQUID GLASS KONFIGURATSIYASI (Light / Dark moslashuvchan)
// ===========================================================================

const LIQUID_MODAL_SURFACE_CONFIG = {
  glassThickness: 48,
  bezelWidth: 16,
  ior: 1.46,
  scaleRatio: 1.09,
  blur: 8,
  saturate: 1.26,
  chromatic: true,
  dispersion: 0.08,
  specularOpacity: 0.86,
  balancedSpecular: false,
};

const LIQUID_VARIANT_VEIL = {
  modal:
    'bg-gradient-to-b from-white/[0.72] via-white/[0.58] to-white/[0.66] dark:from-[#232736]/[0.72] dark:via-[#151822]/[0.64] dark:to-[#11141c]/[0.72]',
  'modal-solid':
    'bg-white/[0.92] dark:bg-[#171a24]/[0.92]',
};

const LIQUID_VARIANT_FRAME = {
  modal:
    'ring-1 ring-inset ring-white/[0.7] dark:ring-white/[0.16] shadow-[0_20px_54px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)]',
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

// iOS Accessibility: "Reduce Transparency" yoqilgan bo'lsa avtomatik aniqroq ko'rsatadi
const useReducedTransparency = () => {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();

    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  return reduced;
};

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_MODAL_SURFACE_CONFIG,
  variant = 'modal',
  radius = 30,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const reducedTransparency = useReducedTransparency();
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    if (!hostRef.current) return undefined;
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

  const veilKey =
    reducedTransparency && variant.startsWith('modal') ? 'modal-solid' : variant;
  const veilCls = LIQUID_VARIANT_VEIL[veilKey] || '';
  const frameCls = LIQUID_VARIANT_FRAME[variant] || '';

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto overflow-hidden ${frameCls} ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {veilCls && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[inherit] transition-colors duration-200 ${veilCls}`}
        />
      )}
      {children}
    </Component>
  );
};

// Shisha ortidan sinib ko'rinishi uchun yengil ambient mesh fon
const LiquidAmbientBackdrop = ({ visible }) => (
  <m.div
    aria-hidden="true"
    initial={{ opacity: 0 }}
    animate={{ opacity: visible ? 1 : 0 }}
    transition={{ duration: 0.35, ease: 'easeOut' }}
    className="pointer-events-none fixed inset-0 overflow-hidden bg-[#f4f7fc] dark:bg-[#06080f] transition-colors duration-300"
    style={{ height: '100dvh' }}
  >
    {/* Yuqori chap accent nur */}
    <m.div
      animate={{
        x: [0, 26, -12, 0],
        y: [0, 18, 30, 0],
        scale: [1, 1.08, 0.96, 1],
      }}
      transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full opacity-[0.26] dark:opacity-[0.28] blur-[100px]"
      style={{ background: 'var(--accent, #0a84ff)' }}
    />

    {/* Pastki o'ng indigo nur */}
    <m.div
      animate={{
        x: [0, -24, 14, 0],
        y: [0, -20, 10, 0],
        scale: [1, 0.95, 1.07, 1],
      }}
      transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute -bottom-32 -right-24 w-[440px] h-[440px] rounded-full bg-indigo-400/[0.24] dark:bg-indigo-500/[0.22] blur-[110px]"
    />

    {/* Markaziy yumshoq binafsha/moviy yorug'lik */}
    <m.div
      animate={{
        scale: [0.94, 1.08, 0.94],
        opacity: [0.55, 0.85, 0.55],
      }}
      transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full bg-sky-300/[0.22] dark:bg-purple-600/[0.16] blur-[105px]"
    />

    {/* Yuqori yengil specular yuvish */}
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.72),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_55%)]" />
  </m.div>
);

// ===========================================================================
// LOGIN SAHIFASI
// ===========================================================================

const Login = () => {
  const navigate = useNavigate();
  const isAuth = useSelector(selectIsAuthenticated);
  const isInitialized = useSelector(selectIsInitialized);

  useEffect(() => {
    if (isInitialized && isAuth) {
      navigate('/chats', { replace: true });
    }
  }, [isAuth, isInitialized, navigate]);

  const showScreen = !isInitialized || !isAuth;

  return (
    <div
      className="fixed inset-0 w-full overflow-hidden overscroll-none touch-none"
      style={{ height: '100dvh' }}
    >
      <LiquidAmbientBackdrop visible={showScreen} />

      <AnimatePresence mode="wait">
        {!isInitialized ? (
          <m.div
            key="auth-loader"
            role="status"
            aria-label="Yuklanmoqda"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4"
            style={{ height: '100dvh' }}
          >
            <m.div
              initial={{ opacity: 0, scale: 0.92, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -8 }}
              transition={springTransition}
              className="relative"
            >
              {/* Karta ortida yumshoq pulsatsiya */}
              <m.div
                aria-hidden="true"
                animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.45, 0.85, 0.45] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -inset-4 rounded-[38px] blur-2xl"
                style={{ background: 'color-mix(in srgb, var(--accent, #0a84ff) 24%, transparent)' }}
              />

              <LiquidCapsule
                config={LIQUID_MODAL_SURFACE_CONFIG}
                variant="modal"
                radius={30}
                className="relative w-28 h-28 rounded-[30px] flex items-center justify-center"
              >
                <div className="relative z-10 flex items-center justify-center">
                  <Loader fullScreen={false} />
                </div>
              </LiquidCapsule>
            </m.div>
          </m.div>
        ) : !isAuth ? (
          <m.div
            key="auth-form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-10 w-full bg-transparent overflow-hidden overscroll-none touch-none"
            style={{ height: '100dvh' }}
          >
            <LoginForm />
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default Login;