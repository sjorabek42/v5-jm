import { m } from 'framer-motion';

// ============================================================================
// iOS KABI SILLIQ SAHIFA ALMASHINUVI (HARDWARE ACCELERATED)
// ============================================================================
// Eslatma: ilgari bu komponent ikki xil ko'rinishda mavjud edi — biri shu
// faylda (hech qayerda ishlatilmagan), biri App.jsx ichida inline (haqiqatda
// ishlatilayotgani). Dizayn o'zgarmasligi uchun ANIQ ishlatilayotgan versiya
// saqlab qolindi va endi yagona manba shu fayl.
const AnimatedPage = ({ children }) => (
  <m.div
    initial={{ x: '100%', opacity: 0.8 }} // O'ngdan kirib keladi
    animate={{ x: 0, opacity: 1 }}
    exit={{ x: '-20%', opacity: 0 }} // Chapga ozgina surilib yo'qoladi (iOS style)
    transition={{ type: 'spring', stiffness: 300, damping: 30, mass: 0.8 }} // Fizik silliqlik
    className="w-full h-full absolute inset-0 overflow-hidden transform-gpu will-change-transform"
  >
    {children}
  </m.div>
);

export default AnimatedPage;
