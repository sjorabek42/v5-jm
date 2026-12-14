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
    initial={{ x: '24px', opacity: 0 }}
    animate={{ x: 0, opacity: 1 }}
    exit={{ x: '-16px', opacity: 0 }}
    transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.6 }}
    className="w-full h-full absolute inset-0 overflow-hidden transform-gpu will-change-transform"
  >
    {children}
  </m.div>
);

export default AnimatedPage;
