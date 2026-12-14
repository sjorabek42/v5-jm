import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import { selectIsAuthenticated, selectIsInitialized } from '../redux/authSlice';
import SignupForm from '../components/auth/SignupForm';
import Loader from '../components/ui/Loader';

const Signup = () => {
  const navigate = useNavigate();
  const isAuth = useSelector(selectIsAuthenticated);
  const isInitialized = useSelector(selectIsInitialized);

  useEffect(() => {
    if (isInitialized && isAuth) {
      navigate('/chats', { replace: true });
    }
  }, [isAuth, isInitialized, navigate]);

  return (
    <AnimatePresence mode="wait">
      {!isInitialized ? (
        <m.div
          key="auth-loader"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95 }}
          className="fixed inset-0 bg-white dark:bg-black flex flex-col items-center justify-center z-50 transition-colors duration-300"
          style={{ height: '100dvh' }}
        >
          <Loader fullScreen={true} />
        </m.div>
      ) : !isAuth ? (
        <m.div
          key="signup-form"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 w-full bg-white dark:bg-black overflow-hidden overscroll-none touch-none transition-colors duration-300"
          style={{ height: '100dvh' }}
        >
          <SignupForm />
        </m.div>
      ) : null}
    </AnimatePresence>
  );
};

export default Signup;
