/** @type {import('tailwindcss').Config} */
export default {
  future: {
    hoverOnlyWhenSupported: true, // Mobil qurilmalarda xunuk hover yopishib qolishini o'chiradi
  },
  // 'class' rejimi siz ishlatayotgan JavaScript mantiqiga 
  // (document.documentElement.classList.add('dark')) mos keladi
  darkMode: 'class', 
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // CSS o'zgaruvchilar orqali — Sozlamalar → Mavzu'da tanlangan accent
      // rang bilan avtomatik sinxron (qattiq yozilgan ranglar emas).
      colors: {
        accent: {
          DEFAULT: 'var(--accent)',
          light: 'var(--accent-light)',
        },
      },
      // Chat/ro'yxat panellari va desktop split-view uchun barqaror kenglik
      // qadamlari (magic-number arbitrary values o'rniga nomlangan token).
      spacing: {
        'sidebar-rail': '76px',
        'list-pane': '380px',
        'list-pane-lg': '420px',
      },
    },
  },
  plugins: [],
}
