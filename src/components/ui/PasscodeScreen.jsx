import React, { useState, useEffect, useCallback, useRef } from 'react';
import { m, AnimatePresence, useAnimation } from 'framer-motion';
import { Delete, X, Lock } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';

const shakeVariants = {
  shake: { x: [-12, 12, -8, 8, -4, 4, 0], transition: { duration: 0.45, ease: 'easeInOut' } },
  normal: { x: 0 }
};

const KEYPAD_KEYS = [
  { num: '1', letters: '' },
  { num: '2', letters: 'A B C' },
  { num: '3', letters: 'D E F' },
  { num: '4', letters: 'G H I' },
  { num: '5', letters: 'J K L' },
  { num: '6', letters: 'M N O' },
  { num: '7', letters: 'P Q R S' },
  { num: '8', letters: 'T U V' },
  { num: '9', letters: 'W X Y Z' },
];

const PasscodeScreen = ({ 
  mode = 'verify',
  onSuccess,
  onClose,
  savedPasscode = null,
  passcodeLength = 4
}) => {
  const [passcode, setPasscode] = useState('');
  const [setupStep, setSetupStep] = useState(1);
  const [firstPasscode, setFirstPasscode] = useState('');
  const [errorText, setErrorText] = useState('');
  const isProcessingRef = useRef(false);

  const controls = useAnimation();

  useHistoryBackClose(Boolean(onClose), () => onClose?.());

  const [failedAttempts, setFailedAttempts] = useState(() => 
    parseInt(localStorage.getItem('app_failed_attempts') || '0', 10)
  );
  const [lockoutUntil, setLockoutUntil] = useState(() => 
    parseInt(localStorage.getItem('app_lockout_time') || '0', 10)
  );
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (lockoutUntil > 0) {
      const updateRemaining = () => {
        const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
        if (remaining <= 0) {
          setTimeLeft(0);
          setLockoutUntil(0);
          setFailedAttempts(0);
          localStorage.removeItem('app_lockout_time');
          localStorage.removeItem('app_failed_attempts');
          setErrorText('');
        } else {
          setTimeLeft(remaining);
        }
      };

      updateRemaining();
      const interval = setInterval(updateRemaining, 1000);
      return () => clearInterval(interval);
    }
  }, [lockoutUntil]);

  const handleKeyPress = useCallback((val) => {
    if (timeLeft > 0 || isProcessingRef.current) return;
    setPasscode(prev => (prev.length < passcodeLength ? prev + val : prev));
    setErrorText('');
  }, [passcodeLength, timeLeft]);

  const handleDelete = useCallback(() => {
    if (timeLeft > 0 || isProcessingRef.current) return;
    setPasscode(prev => prev.slice(0, -1));
    setErrorText('');
  }, [timeLeft]);

  const handleWrongPasscode = useCallback(() => {
    const newAttempts = failedAttempts + 1;
    setFailedAttempts(newAttempts);
    localStorage.setItem('app_failed_attempts', newAttempts.toString());
    
    if (newAttempts >= 5) {
      const lockTime = Date.now() + 30000;
      setLockoutUntil(lockTime);
      localStorage.setItem('app_lockout_time', lockTime.toString());
      setPasscode('');
      if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
    } else {
      setErrorText(`Parol noto'g'ri`);
      controls.start('shake');
      setTimeout(() => {
        setPasscode('');
        isProcessingRef.current = false;
      }, 400);
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    }
  }, [failedAttempts, controls]);

  useEffect(() => {
    if (passcode.length === passcodeLength && timeLeft === 0 && !isProcessingRef.current) {
      isProcessingRef.current = true;

      const targetPasscode = savedPasscode !== null && savedPasscode !== undefined 
        ? String(savedPasscode) 
        : null;

      if (mode === 'verify' || mode === 'remove') {
        if (passcode === targetPasscode) {
          localStorage.removeItem('app_failed_attempts');
          localStorage.removeItem('app_lockout_time');
          onSuccess?.(passcode);
        } else {
          handleWrongPasscode();
        }
      } 
      else if (mode === 'setup') {
        if (setupStep === 1) {
          setFirstPasscode(passcode);
          setPasscode('');
          setSetupStep(2);
          isProcessingRef.current = false;
        } else {
          if (passcode === firstPasscode) {
            onSuccess?.(passcode);
          } else {
            setErrorText('Parollar mos tushmadi');
            controls.start('shake');
            setTimeout(() => { 
              setPasscode(''); 
              setFirstPasscode(''); 
              setSetupStep(1); 
              isProcessingRef.current = false;
            }, 400);
            if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
          }
        }
      }
    }
  }, [passcode, passcodeLength, mode, savedPasscode, setupStep, firstPasscode, onSuccess, controls, timeLeft, handleWrongPasscode]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') handleKeyPress(e.key);
      if (e.key === 'Backspace') handleDelete();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyPress, handleDelete]);

  return (
    <div className="fixed inset-0 z-[99999] flex flex-col items-center justify-between bg-black/80 backdrop-blur-3xl text-white select-none overflow-hidden font-sans">
      
      {/* Header bar */}
      <div className="w-full flex items-center justify-between px-6 pt-12 pb-4 z-20">
        <div />
        {onClose && mode !== 'verify' && (
          <m.button 
            whileTap={{ scale: 0.9 }}
            onClick={onClose} 
            className="w-9 h-9 flex items-center justify-center bg-white/10 dark:bg-white/15 backdrop-blur-2xl rounded-full border border-white/20 text-white transition-all active:bg-white/25"
          >
            <X size={20} />
          </m.button>
        )}
      </div>

      {/* Main Title & Indicators */}
      <div className="flex flex-col items-center w-full max-w-xs px-4 pt-4">
        {timeLeft > 0 ? (
          <m.div 
            initial={{ scale: 0.9, opacity: 0 }} 
            animate={{ scale: 1, opacity: 1 }} 
            className="flex flex-col items-center text-center space-y-3"
          >
            <div className="w-16 h-16 rounded-3xl bg-white/10 backdrop-blur-2xl border border-white/20 flex items-center justify-center text-white/90 shadow-2xl">
              <Lock size={28} strokeWidth={2.2} />
            </div>
            <h2 className="text-[20px] font-semibold tracking-tight text-white/90">Ilova qulflangan</h2>
            <p className="text-[13.5px] font-medium text-white/60 leading-relaxed">
              Ko'p marta xato kiritildi.<br/>
              <span className="text-white font-bold text-[17px] mt-1.5 block">{timeLeft} soniya kuting</span>
            </p>
          </m.div>
        ) : (
          <div className="flex flex-col items-center w-full">
            <h2 className="text-[21px] font-semibold tracking-tight text-white/95 text-center mb-1">
              {mode === 'verify' ? 'Parolni kiriting' : 
               mode === 'remove' ? 'Joriy parolni kiriting' :
               setupStep === 1 ? 'Yangi parol kiriting' : 'Parolni qayta kiriting'}
            </h2>
            
            <div className="h-6 flex items-center justify-center">
              <AnimatePresence mode="wait">
                {errorText && (
                  <m.p 
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-[13px] font-medium text-red-400 text-center"
                  >
                    {errorText}
                  </m.p>
                )}
              </AnimatePresence>
            </div>

            {/* iOS Liquid Dots Indicator */}
            <m.div 
              animate={controls} 
              variants={shakeVariants} 
              className="flex items-center justify-center gap-5 my-6 h-6"
            >
              {Array.from({ length: passcodeLength }).map((_, i) => {
                const isFilled = passcode.length > i;
                return (
                  <m.div
                    key={i}
                    animate={{
                      scale: isFilled ? [1, 1.25, 1.1] : 1,
                      backgroundColor: isFilled ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 255, 255, 0)',
                      borderColor: isFilled ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 255, 255, 0.4)',
                      boxShadow: isFilled ? '0 0 16px rgba(255, 255, 255, 0.5)' : 'none'
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className="w-3.5 h-3.5 rounded-full border-[1.5px]"
                  />
                );
              })}
            </m.div>
          </div>
        )}
      </div>

      {/* iOS Liquid Keypad */}
      <div className={`w-full max-w-[320px] px-4 pb-12 transition-all duration-300 ${timeLeft > 0 ? 'opacity-25 pointer-events-none' : 'opacity-100'}`}>
        <div className="grid grid-cols-3 gap-y-4 gap-x-6 justify-items-center">
          {KEYPAD_KEYS.map((item) => (
            <m.button
              key={item.num}
              whileTap={{ scale: 0.88, backgroundColor: 'rgba(255, 255, 255, 0.32)' }}
              transition={{ type: 'spring', stiffness: 600, damping: 30 }}
              onPointerDown={(e) => { e.preventDefault(); handleKeyPress(item.num); }}
              className="w-[76px] h-[76px] rounded-full flex flex-col items-center justify-center bg-white/10 backdrop-blur-2xl border border-white/15 shadow-[0_4px_24px_rgba(0,0,0,0.15)] text-white transition-colors select-none"
              style={{ touchAction: 'none', WebkitTapHighlightColor: 'transparent' }}
            >
              <span className="text-[30px] font-normal leading-none tracking-tight">{item.num}</span>
              {item.letters && (
                <span className="text-[9px] font-bold tracking-[0.18em] text-white/60 uppercase mt-0.5">
                  {item.letters}
                </span>
              )}
            </m.button>
          ))}

          {/* Bottom Row: Empty space, 0, Delete */}
          <div className="w-[76px] h-[76px]" />

          <m.button
            key="0"
            whileTap={{ scale: 0.88, backgroundColor: 'rgba(255, 255, 255, 0.32)' }}
            transition={{ type: 'spring', stiffness: 600, damping: 30 }}
            onPointerDown={(e) => { e.preventDefault(); handleKeyPress('0'); }}
            className="w-[76px] h-[76px] rounded-full flex items-center justify-center bg-white/10 backdrop-blur-2xl border border-white/15 shadow-[0_4px_24px_rgba(0,0,0,0.15)] text-white transition-colors select-none"
            style={{ touchAction: 'none', WebkitTapHighlightColor: 'transparent' }}
          >
            <span className="text-[30px] font-normal leading-none">0</span>
          </m.button>

          <m.button
            key="delete"
            whileTap={{ scale: 0.86 }}
            transition={{ type: 'spring', stiffness: 600, damping: 30 }}
            onPointerDown={(e) => { e.preventDefault(); handleDelete(); }}
            disabled={passcode.length === 0}
            className="w-[76px] h-[76px] rounded-full flex items-center justify-center text-white/80 active:text-white disabled:opacity-0 transition-opacity select-none"
            style={{ touchAction: 'none', WebkitTapHighlightColor: 'transparent' }}
          >
            <Delete size={26} strokeWidth={1.8} />
          </m.button>
        </div>
      </div>

    </div>
  );
};

export default PasscodeScreen;
