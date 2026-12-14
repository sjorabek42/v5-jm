import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { ArrowRight, ArrowLeft, Loader2, Eye, EyeOff, Check, X, RotateCcw } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import toast from 'react-hot-toast';

const GenderChip = ({ value, current, onSelect, label }) => (
  <button
    type="button"
    onClick={() => onSelect(value)}
    className={`flex-1 h-11 rounded-xl text-[13.5px] font-bold transition-all border transform-gpu active:scale-[0.98] ${
      current === value
        ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-md shadow-[var(--accent)]/20'
        : 'bg-neutral-50 dark:bg-white/[0.03] text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-white/[0.05]'
    }`}
  >
    {label}
  </button>
);

const SignupForm = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // 1 = Hisob, 2 = Profil, 3 = OTP
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  // Step 1: Account
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState(null); // null | 'checking' | 'free' | 'taken' | 'invalid'
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 2: Profile
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');

  // Step 3: 8-digit OTP
  const [otp, setOtp] = useState(['', '', '', '', '', '', '', '']);
  const otpRefs = useRef([]);
  const [resendTimer, setResendTimer] = useState(0);

  const checkTimer = useRef(null);
  const containerRef = useRef(null);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const usernameValid = /^[a-z0-9_]{5,32}$/.test(username);

  // ----------------------------------------
  // 📱 Mobile Viewport Optimization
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
  // 🔍 Username Check Debounce
  // ----------------------------------------
  useEffect(() => {
    clearTimeout(checkTimer.current);
    if (!username) { setUsernameStatus(null); return; }
    if (!usernameValid) { setUsernameStatus('invalid'); return; }

    setUsernameStatus('checking');
    checkTimer.current = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id').eq('username', username).maybeSingle();
      setUsernameStatus(data ? 'taken' : 'free');
    }, 450);

    return () => clearTimeout(checkTimer.current);
  }, [username, usernameValid]);

  // ----------------------------------------
  // ⏱️ Resend OTP Timer
  // ----------------------------------------
  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  // ----------------------------------------
  // Step 1 -> Step 2
  // ----------------------------------------
  const handleStep1Next = (e) => {
    e.preventDefault();
    if (!emailValid) { toast.error("To'g'ri email manzil kiriting"); return; }
    if (usernameStatus !== 'free') {
      toast.error(usernameStatus === 'taken' ? 'Bu username band' : "Username kamida 5 ta lotin harf/raqamdan iborat bo'lsin");
      return;
    }
    if (password.length < 6) { toast.error("Parol kamida 6 belgidan iborat bo'lsin"); return; }
    if (password !== confirmPassword) { toast.error('Parollar mos kelmadi'); return; }
    setStep(2);
  };

  // ----------------------------------------
  // Step 2 -> Send OTP Code & Step 3
  // ----------------------------------------
  const handleSendOTP = useCallback(async (e) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) { toast.error('Ism va familiyani kiriting'); return; }

    setLoading(true);

    try {
      // Supabase-ga sign up so'rovi yuboriladi (OTP kod pochtaga boradi)
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          data: {
            username,
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            dob: dob || null,
            gender: gender || null,
          },
        },
      });

      if (error) throw error;

      toast.success('Pochtangizga 8 xonali tasdiqlash kodi yuborildi!');
      setStep(3);
      setResendTimer(60);
    } catch (err) {
      if (err.message?.includes('already registered')) {
        toast.error('Ushbu email allaqachon ro\'yxatdan o\'tgan');
      } else {
        toast.error(err.message || "Ro'yxatdan o'tishda xatolik");
      }
    } finally {
      setLoading(false);
    }
  }, [email, password, username, firstName, lastName, dob, gender]);

  // ----------------------------------------
  // 🔢 8-Digit OTP Handlers
  // ----------------------------------------
  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);

    if (value && index < 7) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim().slice(0, 8);
    if (/^\d+$/.test(pastedData)) {
      const digits = pastedData.split('');
      const newOtp = [...otp];
      digits.forEach((digit, idx) => {
        if (idx < 8) newOtp[idx] = digit;
      });
      setOtp(newOtp);
      otpRefs.current[Math.min(digits.length, 7)]?.focus();
    }
  };

  // ----------------------------------------
  // Step 3 -> Verify OTP (Final Registration)
  // ----------------------------------------
  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    const otpCode = otp.join('');
    if (otpCode.length !== 8) {
      toast.error('8 xonali kodni to\'liq kiriting');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpCode,
        type: 'signup',
      });

      if (error) throw error;

      if (data?.session) {
        toast.success("Xush kelibsiz, Jora'ga a'zo bo'ldingiz!");
        navigate('/');
      }
    } catch (err) {
      toast.error(err.message || "Kod noto'g'ri yoki muddati o'tgan");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendTimer > 0) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      });
      if (error) throw error;
      toast.success('Yangi 8 xonali kod qayta yuborildi!');
      setResendTimer(60);
    } catch (err) {
      toast.error(err.message || 'Kodni yuborishda xatolik');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full flex flex-col md:flex-row bg-white dark:bg-black overflow-hidden select-none transition-colors duration-300 transform-gpu"
      style={{ height: '100dvh' }}
    >
      {/* Chap tomondagi desktop banner - Original design */}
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
              <path d="M12 2C6.48 2 2 6.48 2 12C2 14.84 3.19 17.4 5.09 19.22L4.05 22L7 21C8.5 21.6 10.2 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z" fill="white"/>
            </svg>
          </div>
          <h1 className="text-5xl font-black text-black dark:text-white tracking-tighter leading-none transition-colors duration-300">
            Bizga<br/>Qo'shiling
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
            type="button"
            onClick={() => (step === 1 ? navigate('/login') : setStep((s) => s - 1))}
            className="flex items-center gap-1.5 text-[13px] font-bold text-neutral-500 dark:text-slate-400 hover:text-black dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={15} /> Orqaga
          </button>
          <span className="text-[11px] font-black text-neutral-400 dark:text-slate-500 tracking-widest uppercase">
            {step}/3
          </span>
        </header>

        <main className="flex-1 flex flex-col justify-center px-6 sm:px-16 md:px-20 relative overflow-y-auto custom-scrollbar transform-gpu">
          <div className="max-w-[360px] w-full mx-auto py-8 transform-gpu">
            {step === 1 && (
              <m.form
                key="step1"
                onSubmit={handleStep1Next}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-8 transform-gpu will-change-transform"
              >
                <header className="space-y-2 text-center md:text-left select-none">
                  <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                    Hisob yaratish
                  </h2>
                  <p className="text-neutral-400 dark:text-slate-500 text-[15px] font-semibold transition-colors duration-300">
                    Email, username va parol tanlang
                  </p>
                </header>

                <div className="space-y-3">
                  <div className="rounded-2xl border border-neutral-200 dark:border-white/[0.05] overflow-hidden bg-neutral-50 dark:bg-[#161618]/40 backdrop-blur-md shadow-inner transition-colors duration-300 transform-gpu">
                    {/* Real Email Field */}
                    <div className="relative border-b border-neutral-100 dark:border-white/[0.04]">
                      <input
                        type="email"
                        required
                        placeholder="Email manzil"
                        className="w-full bg-transparent p-4 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-colors"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>

                    {/* Username Field */}
                    <div className="relative border-b border-neutral-100 dark:border-white/[0.04] flex items-center">
                      <input
                        type="text"
                        autoCorrect="off"
                        autoCapitalize="none"
                        placeholder="Foydalanuvchi nomi"
                        className="w-full bg-transparent p-4 pr-12 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-colors"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      />
                      <span className="absolute right-4 flex items-center gap-1.5 pointer-events-none">
                        {usernameStatus === 'checking' && <Loader2 size={14} className="animate-spin text-neutral-400" />}
                        {usernameStatus === 'free' && <Check size={16} className="text-emerald-500" />}
                        {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <X size={16} className="text-red-500" />}
                      </span>
                    </div>

                    {/* Password Field */}
                    <div className="relative flex items-center border-b border-neutral-100 dark:border-white/[0.04]">
                      <input
                        type={showPass ? 'text' : 'password'}
                        placeholder="Parol"
                        className="w-full bg-transparent p-4 pr-12 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-colors tracking-wide"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-4 text-[var(--accent)] p-1 active:opacity-50 transition-opacity"
                      >
                        {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* Confirm Password Field */}
                    <div className="relative flex items-center">
                      <input
                        type={showPass ? 'text' : 'password'}
                        placeholder="Parolni tasdiqlang"
                        className="w-full bg-transparent p-4 text-[15px] font-semibold outline-none text-black dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 transition-colors tracking-wide"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  {usernameStatus === 'invalid' && username && (
                    <p className="text-[11.5px] text-red-500 font-semibold px-1">
                      Kamida 5 ta, faqat lotin harf/raqam/pastki chiziqcha
                    </p>
                  )}
                </div>

                <m.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl transition-all duration-300 transform-gpu translate-z-0"
                >
                  Davom etish<ArrowRight size={16} strokeWidth={2.5} />
                </m.button>
              </m.form>
            )}

            {step === 2 && (
              <m.form
                key="step2"
                onSubmit={handleSendOTP}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-8 transform-gpu will-change-transform"
              >
                <header className="space-y-2 text-center md:text-left select-none">
                  <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                    Sizni tanishtiring
                  </h2>
                  <p className="text-neutral-400 dark:text-slate-500 text-[15px] font-semibold transition-colors duration-300">
                    Bular boshqalarga ko'rinadi
                  </p>
                </header>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="Ism"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="h-12 px-4 bg-neutral-50 dark:bg-white/[0.03] rounded-xl text-[14.5px] font-semibold outline-none border border-neutral-200 dark:border-white/[0.05] text-black dark:text-white transition-colors"
                    />
                    <input
                      placeholder="Familiya"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="h-12 px-4 bg-neutral-50 dark:bg-white/[0.03] rounded-xl text-[14.5px] font-semibold outline-none border border-neutral-200 dark:border-white/[0.05] text-black dark:text-white transition-colors"
                    />
                  </div>

                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full h-12 px-4 bg-neutral-50 dark:bg-white/[0.03] rounded-xl text-[14.5px] font-semibold outline-none border border-neutral-200 dark:border-white/[0.05] text-black dark:text-white [color-scheme:light_dark] transition-colors"
                  />

                  <div className="flex gap-2">
                    <GenderChip value="erkak" current={gender} onSelect={setGender} label="Erkak" />
                    <GenderChip value="ayol" current={gender} onSelect={setGender} label="Ayol" />
                    <GenderChip value="boshqa" current={gender} onSelect={setGender} label="Boshqa" />
                  </div>
                </div>

                <m.button
                  whileTap={{ scale: 0.97 }}
                  disabled={loading}
                  type="submit"
                  className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl disabled:opacity-50 transition-all duration-300 transform-gpu translate-z-0"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" size={18} /> Yuborilmoqda...
                    </>
                  ) : (
                    <>
                      Kodni olish <ArrowRight size={16} strokeWidth={2.5} />
                    </>
                  )}
                </m.button>
              </m.form>
            )}

            {step === 3 && (
              <m.form
                key="step3"
                onSubmit={handleVerifyOTP}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-8 transform-gpu will-change-transform"
              >
                <header className="space-y-2 text-center md:text-left select-none">
                  <h2 className="text-[32px] font-black text-black dark:text-white tracking-tight transition-colors duration-300">
                    Kodni kiriting
                  </h2>
                  <p className="text-neutral-400 dark:text-slate-500 text-[14px] font-semibold transition-colors duration-300">
                    <span className="text-black dark:text-white font-bold">{email}</span> manziliga yuborilgan 8 xonali kod:
                  </p>
                </header>

                {/* 8-Digit OTP Inputs */}
                <div className="grid grid-cols-8 gap-1.5" onPaste={handleOtpPaste}>
                  {otp.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => (otpRefs.current[index] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className="w-full h-12 bg-neutral-50 dark:bg-white/[0.03] text-center text-[18px] font-black rounded-xl border border-neutral-200 dark:border-white/[0.05] text-black dark:text-white outline-none focus:border-[var(--accent)] transition-colors"
                    />
                  ))}
                </div>

                <m.button
                  whileTap={{ scale: 0.97 }}
                  disabled={loading || otp.join('').length !== 8}
                  type="submit"
                  className="w-full h-14 bg-black text-white hover:bg-neutral-900 dark:bg-white dark:hover:bg-neutral-200 dark:text-black text-[15px] font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl disabled:opacity-50 transition-all duration-300 transform-gpu translate-z-0"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" size={18} /> Tekshirilmoqda...
                    </>
                  ) : (
                    'Tasdiqlash va Kirish'
                  )}
                </m.button>

                <div className="text-center pt-1">
                  {resendTimer > 0 ? (
                    <p className="text-[12px] font-semibold text-neutral-400">
                      Qayta yuborish: <span className="text-black dark:text-white font-bold">{resendTimer}s</span>
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendCode}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--accent)] hover:underline active:opacity-50"
                    >
                      <RotateCcw size={13} /> Kodni qayta yuborish
                    </button>
                  )}
                </div>
              </m.form>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default SignupForm;