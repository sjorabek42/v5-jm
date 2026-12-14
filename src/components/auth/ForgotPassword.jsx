import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowLeft, Loader2, Eye, EyeOff, Network, CheckCircle2, RefreshCw, Mail } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';

const STORAGE_KEY = 'jora_id_forgot_password_state';

// Email o'rtasini yulduzchalar bilan niqoblash funksiyasi
const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email;
  const [localPart, domain] = email.split('@');
  if (localPart.length <= 2) {
    return `${localPart[0]}***@${domain}`;
  }
  const visibleStart = localPart.slice(0, 2);
  const visibleEnd = localPart.slice(-1);
  return `${visibleStart}***${visibleEnd}@${domain}`;
};

const ForgotPassword = () => {
  const navigate = useNavigate();

  // ----------------------------------------
  // 💾 LocalStorage'dan Holatni Tiklash
  // ----------------------------------------
  const getInitialState = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('State restore error:', e);
    }
    return null;
  };

  const savedState = getInitialState();

  // Form State-lari
  const [step, setStep] = useState(savedState?.step || 1);
  const [identifier, setIdentifier] = useState(savedState?.identifier || '');
  const [targetEmail, setTargetEmail] = useState(savedState?.targetEmail || '');
  const [otpSentAt, setOtpSentAt] = useState(savedState?.otpSentAt || null);

  const [otp, setOtp] = useState(Array(8).fill(''));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  const containerRef = useRef(null);
  const otpInputRefs = useRef([]);

  // ----------------------------------------
  // 🔄 State'ni LocalStorage'ga Avto-saqlash
  // ----------------------------------------
  useEffect(() => {
    if (step > 1 && step < 4) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          step,
          identifier,
          targetEmail,
          otpSentAt,
        })
      );
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [step, identifier, targetEmail, otpSentAt]);

  // ----------------------------------------
  // 📱 Mobile Viewport Height Optimization
  // ----------------------------------------
  useEffect(() => {
    let ticking = false;

    const updateViewportHeight = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (containerRef.current) {
            const height = window.visualViewport
              ? window.visualViewport.height
              : window.innerHeight;
            containerRef.current.style.height = `${height}px`;
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', updateViewportHeight, { passive: true });
      window.visualViewport.addEventListener('scroll', updateViewportHeight, { passive: true });
    } else {
      window.addEventListener('resize', updateViewportHeight, { passive: true });
    }

    updateViewportHeight();

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', updateViewportHeight);
        window.visualViewport.removeEventListener('scroll', updateViewportHeight);
      } else {
        window.removeEventListener('resize', updateViewportHeight);
      }
    };
  }, []);

  // ----------------------------------------
  // ⏳ Timestamp asosidagi OTP Taymer
  // ----------------------------------------
  useEffect(() => {
    let interval = null;
    if (step === 2 && otpSentAt) {
      const updateTimer = () => {
        const now = Date.now();
        const elapsed = Math.floor((now - otpSentAt) / 1000);
        const remaining = Math.max(0, 60 - elapsed);

        setResendTimer(remaining);
        if (remaining === 0) {
          setCanResend(true);
        } else {
          setCanResend(false);
        }
      };

      updateTimer();
      interval = setInterval(updateTimer, 1000);
    }
    return () => clearInterval(interval);
  }, [step, otpSentAt]);

  // ----------------------------------------
  // 1-BOSQICH: Username/Email orqali kod yuborish
  // ----------------------------------------
  const handleSendCode = async (e) => {
    if (e) e.preventDefault();

    const cleanInput = identifier.trim();
    if (!cleanInput) return toast.error("Username yoki emailni kiriting");

    setLoading(true);

    try {
      let resolvedEmail = '';
      const isEmail = cleanInput.includes('@');

      if (isEmail) {
        resolvedEmail = cleanInput.toLowerCase();
      } else {
        const cleanUsername = cleanInput.toLowerCase();
        const { data: profile } = await supabase
          .from('profiles')
          .select('email, is_blocked')
          .ilike('username', cleanUsername)
          .maybeSingle();

        if (profile?.is_blocked) {
          toast.error("Ushbu akkaunt bloklangan!");
          setLoading(false);
          return;
        }

        if (profile?.email) {
          resolvedEmail = profile.email;
        } else {
          resolvedEmail = `${cleanUsername}@jora.net`;
        }
      }

      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(resolvedEmail);
      if (resetErr) throw resetErr;

      const now = Date.now();
      setTargetEmail(resolvedEmail);
      setOtpSentAt(now);
      setStep(2);
      setCanResend(false);
      toast.success("Tasdiqlash kodi pochtangizga yuborildi!");
    } catch (err) {
      toast.error(err.message || "Kodni yuborishda xatolik yuz berdi");
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------------
  // 8-Digit OTP Katakchalari Boshqaruvi
  // ----------------------------------------
  const handleOtpChange = useCallback((index, value) => {
    const cleanVal = value.replace(/\D/g, '').slice(-1);

    setOtp((prev) => {
      const next = [...prev];
      next[index] = cleanVal;
      return next;
    });

    if (cleanVal && index < 7) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }, []);

  const handleOtpKeyDown = useCallback((index, e) => {
    if (e.key === 'Backspace') {
      if (!otp[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    }
  }, [otp]);

  const handleOtpPaste = useCallback((e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim().replace(/\D/g, '');
    if (pastedData.length === 8) {
      setOtp(pastedData.split(''));
      otpInputRefs.current[7]?.focus();
    }
  }, []);

  // ----------------------------------------
  // 2-BOSQICH: 8-Xonali Kodni Tasdiqlash
  // ----------------------------------------
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    const code = otp.join('');

    if (code.length < 8) {
      return toast.error("8 xonali kodni to'liq kiriting");
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token: code,
        type: 'recovery',
      });

      if (error) throw error;

      setStep(3);
      toast.success("Kod tasdiqlandi!");
    } catch (err) {
      toast.error(err.message || "Tasdiqlash kodi noto'g'ri yoki muddati o'tgan");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!canResend) return;
    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail);
      if (error) throw error;

      const now = Date.now();
      setOtpSentAt(now);
      setCanResend(false);
      setOtp(Array(8).fill(''));
      toast.success("Yangi kod yuborildi");
    } catch (err) {
      toast.error(err.message || "Qayta yuborishda xatolik");
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------------
  // 3-BOSQICH: Yangi Parolni Saqlash
  // ----------------------------------------
  const handleUpdatePassword = async (e) => {
    if (e) e.preventDefault();

    if (newPassword.length < 6) {
      return toast.error("Parol kamida 6 belgidan iborat bo'lishi kerak");
    }
    if (newPassword !== confirmPassword) {
      return toast.error("Parollar bir-biriga mos kelmadi");
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      localStorage.removeItem(STORAGE_KEY);
      setStep(4);
      toast.success("Parol muvaffaqiyatli yangilandi!");
    } catch (err) {
      toast.error(err.message || "Parolni o'zgartirishda xatolik");
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step === 1) {
      localStorage.removeItem(STORAGE_KEY);
      navigate('/login');
    } else {
      const prevStep = step - 1;
      setStep(prevStep);
      if (prevStep === 1) {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  };

  const maskedEmailDisplay = useMemo(() => maskEmail(targetEmail), [targetEmail]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full flex flex-col md:flex-row bg-white dark:bg-black overflow-hidden select-none transition-colors duration-300 transform-gpu"
      style={{ height: '100dvh' }}
    >
      {/* Chap tomondagi desktop banner */}
      <div className="hidden md:flex md:w-1/2 bg-gradient-to-b from-neutral-50 to-white dark:from-[#0a0a0c] dark:to-black items-center justify-center border-r border-neutral-100 dark:border-white/[0.04] relative transition-colors duration-300 transform-gpu overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[50dvw] h-[50dvw] bg-[var(--accent)]/5 dark:bg-[var(--accent)]/10 blur-[120px] rounded-full pointer-events-none transform-gpu translate-z-0 will-change-transform" />
        <m.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="text-center z-10 transform-gpu"
        >
          <div className="w-24 h-24 bg-gradient-to-tr from-[var(--accent)] to-[#1d9ffe] rounded-[28px] flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-[var(--accent)]/20 border border-black/5 dark:border-white/10 transform-gpu">
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2C6.48 2 2 6.48 2 12C2 14.84 3.19 17.4 5.09 19.22L4.05 22L7 21C8.5 21.6 10.2 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z"
                fill="white"
              />
            </svg>
          </div>
          <h1 className="text-5xl font-black text-black dark:text-white tracking-tighter leading-none transition-colors duration-300">
            Parolni<br />Tiklash
          </h1>
          <p className="text-neutral-400 dark:text-slate-500 text-[14px] font-bold mt-4 tracking-widest uppercase transition-colors duration-300">
            JORA Messenger
          </p>
        </m.div>
      </div>

      {/* O'ng tomondagi asosiy forma qismi */}
      <div className="flex-1 flex flex-col bg-white dark:bg-black relative h-full transition-colors duration-300 transform-gpu">
        <header className="h-14 flex items-center justify-between px-6 border-b border-neutral-100 dark:border-white/[0.04] bg-white/60 dark:bg-black/40 backdrop-blur-md shrink-0 z-30 transition-colors duration-300 transform-gpu">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-slate-400 hover:text-black dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={16} strokeWidth={2.5} />
            <span>Orqaga</span>
          </button>

          <span className="text-[15px] font-black text-black dark:text-white tracking-widest uppercase flex items-center gap-2 transition-colors duration-300">
            JORA ID <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          </span>
        </header>

        <main className="flex-1 flex flex-col justify-center px-6 sm:px-16 md:px-20 relative overflow-y-auto custom-scrollbar transform-gpu">
          <div className="max-w-[360px] w-full mx-auto py-8 transform-gpu">
            <AnimatePresence mode="wait">
              {/* STEP 1: IDENTIFICATION */}
              {step === 1 && (
                <m.div
                  key="step1"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-8 transform-gpu will-change-transform"
                >
                  <header className="space-y-2 text-center md:text-left select-none">
                    <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                      Parolni Tiklash
                    </h2>
                    <p className="text-neutral-400 dark:text-slate-500 text-[15px] font-semibold transition-colors duration-300">
                      Hisobingizga bog'langan Username yoki Emailingizni kiriting
                    </p>
                  </header>

                  <div className="space-y-5">
                    <div className="rounded-2xl border border-neutral-200 dark:border-white/[0.05] overflow-hidden bg-neutral-50 dark:bg-[#161618]/40 backdrop-blur-md shadow-inner transition-colors duration-300 transform-gpu">
                      <div className="relative flex items-center group">
                        <input
                          type="text"
                          autoCorrect="off"
                          autoCapitalize="none"
                          placeholder="Email yoki foydalanuvchi nomi"
                          className="w-full bg-transparent p-4 pr-24 text-[15px] font-semibold outline-none text-black dark:text-white focus:bg-black/[0.01] dark:focus:bg-white/[0.02] placeholder-neutral-400 dark:placeholder-neutral-500 transition-all"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value.replace(/\s/g, ''))}
                          onKeyDown={(e) => e.key === 'Enter' && handleSendCode(e)}
                        />

                        <span className="absolute right-4 text-[11px] font-black text-neutral-400 dark:text-slate-500 tracking-wider bg-neutral-200/50 dark:bg-white/[0.02] border border-neutral-200 dark:border-white/[0.05] px-2.5 py-1 rounded-lg pointer-events-none group-focus-within:text-blue-500 group-focus-within:border-blue-500/20 transition-all">
                          {identifier.includes('@') ? 'Email' : 'Username'}
                        </span>
                      </div>
                    </div>

                    <m.button
                      whileTap={{ scale: 0.97 }}
                      disabled={loading}
                      onClick={handleSendCode}
                      className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-neutral-200 dark:shadow-white/5 disabled:opacity-50 transition-all duration-300 transform-gpu translate-z-0"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="animate-spin" size={18} /> Yuborilmoqda...
                        </>
                      ) : (
                        <>
                          Kodni yuborish <ArrowRight size={16} strokeWidth={2.5} />
                        </>
                      )}
                    </m.button>
                  </div>
                </m.div>
              )}

              {/* STEP 2: 8-DIGIT OTP ENTER */}
              {step === 2 && (
                <m.div
                  key="step2"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-6 transform-gpu will-change-transform"
                >
                  <header className="space-y-2 text-center md:text-left select-none">
                    <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                      OTP Kod
                    </h2>
                    <p className="text-neutral-400 dark:text-slate-500 text-[14px] font-semibold transition-colors duration-300">
                      Tasdiqlash kodi quyidagi pochtaga yuborildi:
                    </p>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-neutral-100 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/[0.08] text-xs font-mono font-bold text-blue-500 dark:text-[var(--accent)] mt-1">
                      <Mail size={13} />
                      <span>{maskedEmailDisplay}</span>
                    </div>
                  </header>

                  <div className="space-y-6">
                    <div className="grid grid-cols-8 gap-1 sm:gap-1.5" onPaste={handleOtpPaste}>
                      {otp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (otpInputRefs.current[idx] = el)}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className="w-full h-12 text-center text-lg font-black rounded-xl bg-neutral-50 dark:bg-[#161618]/60 border border-neutral-200 dark:border-white/[0.08] focus:border-blue-500 dark:focus:border-[var(--accent)] focus:ring-1 focus:ring-blue-500 dark:focus:ring-[var(--accent)] text-black dark:text-white outline-none transition-all"
                        />
                      ))}
                    </div>

                    <m.button
                      whileTap={{ scale: 0.97 }}
                      disabled={loading}
                      onClick={handleVerifyOtp}
                      className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-neutral-200 dark:shadow-white/5 disabled:opacity-50 transition-all duration-300 transform-gpu translate-z-0"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="animate-spin" size={18} /> Tekshirilmoqda...
                        </>
                      ) : (
                        <>
                          Kodni tasdiqlash <ArrowRight size={16} strokeWidth={2.5} />
                        </>
                      )}
                    </m.button>

                    <div className="text-center pt-2">
                      {canResend ? (
                        <button
                          type="button"
                          onClick={handleResendCode}
                          className="text-xs font-bold text-blue-500 dark:text-[var(--accent)] hover:underline inline-flex items-center gap-1.5"
                        >
                          <RefreshCw size={13} /> Kodni qayta yuborish
                        </button>
                      ) : (
                        <p className="text-xs font-semibold text-neutral-400 dark:text-slate-500">
                          Qayta yuborish: <span className="font-mono font-bold text-black dark:text-white">{resendTimer}s</span>
                        </p>
                      )}
                    </div>
                  </div>
                </m.div>
              )}

              {/* STEP 3: NEW PASSWORD */}
              {step === 3 && (
                <m.div
                  key="step3"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="space-y-8 transform-gpu will-change-transform"
                >
                  <header className="space-y-2 text-center md:text-left select-none">
                    <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                      Yangi Parol
                    </h2>
                    <p className="text-neutral-400 dark:text-slate-500 text-[15px] font-semibold transition-colors duration-300">
                      Xavfsiz va kamida 6 xonali yangi parol kiriting
                    </p>
                  </header>

                  <div className="space-y-5">
                    <div className="rounded-2xl border border-neutral-200 dark:border-white/[0.05] overflow-hidden bg-neutral-50 dark:bg-[#161618]/40 backdrop-blur-md shadow-inner transition-colors duration-300 transform-gpu">
                      <div className="relative border-b border-neutral-100 dark:border-white/[0.04] flex items-center">
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          placeholder="Yangi parol"
                          className="w-full bg-transparent p-4 pr-12 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-all tracking-wide"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass(!showNewPass)}
                          className="absolute right-4 text-blue-500 dark:text-[var(--accent)] font-bold active:opacity-50 select-none p-1 transition-colors"
                        >
                          {showNewPass ? <EyeOff size={16} strokeWidth={2.5} /> : <Eye size={16} strokeWidth={2.5} />}
                        </button>
                      </div>

                      <div className="relative flex items-center">
                        <input
                          type={showConfirmPass ? 'text' : 'password'}
                          placeholder="Parolni qayta kiriting"
                          className="w-full bg-transparent p-4 pr-12 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-all tracking-wide"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleUpdatePassword(e)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPass(!showConfirmPass)}
                          className="absolute right-4 text-blue-500 dark:text-[var(--accent)] font-bold active:opacity-50 select-none p-1 transition-colors"
                        >
                          {showConfirmPass ? <EyeOff size={16} strokeWidth={2.5} /> : <Eye size={16} strokeWidth={2.5} />}
                        </button>
                      </div>
                    </div>

                    <m.button
                      whileTap={{ scale: 0.97 }}
                      disabled={loading}
                      onClick={handleUpdatePassword}
                      className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-neutral-200 dark:shadow-white/5 disabled:opacity-50 transition-all duration-300 transform-gpu translate-z-0"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="animate-spin" size={18} /> Saqlanmoqda...
                        </>
                      ) : (
                        <>
                          Parolni yangilash <ArrowRight size={16} strokeWidth={2.5} />
                        </>
                      )}
                    </m.button>
                  </div>
                </m.div>
              )}

              {/* STEP 4: SUCCESS */}
              {step === 4 && (
                <m.div
                  key="step4"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2 }}
                  className="text-center py-4 space-y-6"
                >
                  <div className="w-20 h-20 bg-emerald-500/10 text-emerald-500 rounded-3xl flex items-center justify-center mx-auto border border-emerald-500/20">
                    <CheckCircle2 size={40} strokeWidth={2.2} />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-[28px] font-black text-black dark:text-white tracking-tight">
                      Muvaffaqiyatli!
                    </h2>
                    <p className="text-neutral-400 dark:text-slate-500 text-[14px] font-semibold">
                      Parolingiz yangilandi. Yangi parol orqali tizimga kirishingiz mumkin.
                    </p>
                  </div>

                  <m.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      localStorage.removeItem(STORAGE_KEY);
                      navigate('/login');
                    }}
                    className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl shadow-neutral-200 dark:shadow-white/5 transition-all duration-300 transform-gpu"
                  >
                    Tizimga kirish <ArrowRight size={16} strokeWidth={2.5} />
                  </m.button>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </main>

        <footer className="pb-8 pt-4 px-6 shrink-0 flex flex-col items-center gap-4 select-none transform-gpu">
          <div className="flex items-center gap-2 text-[10px] text-neutral-400 dark:text-slate-600 font-black uppercase tracking-widest bg-neutral-50 dark:bg-white/[0.01] px-4 py-1.5 rounded-full border border-neutral-200 dark:border-white/[0.03] transition-colors duration-300">
            <Network size={13} className="text-emerald-500" />
            <span>JORA NET</span>
          </div>
          <div className="h-1 w-24 bg-neutral-200 dark:bg-neutral-800 rounded-full transition-colors duration-300" />
        </footer>
      </div>
    </div>
  );
};

export default ForgotPassword;