import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'fs';
import { fileURLToPath, URL } from 'node:url';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // Custom sw.js (push, share-target, SPA fallback) is preserved as-is —
    // we only *inject* the hashed build-asset precache list into it, so the
    // app shell (JS/CSS/fonts) is available offline, not just "/".
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectRegister: false, // App.jsx registers the SW itself (also requests notification permission there)
      manifest: false, // public/manifest.json is hand-maintained and linked directly in index.html
      includeManifestIcons: false,
      injectManifest: {
        // Icons/sounds are already small + rarely change; keep the injected
        // precache focused on the actual app shell (JS/CSS) that changes every build.
        globPatterns: ['**/*.{js,css,html}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        enabled: false, // avoid SW/caching headaches during `vite dev`
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  define: {
    // "Sozlamalar → Ilova haqida" bo'limida ko'rsatish uchun — build
    // paytida qattiq yoziladi, runtime'da o'zgarmaydi.
    __APP_VERSION__: JSON.stringify(pkg.version || '1.0.0'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        // Mantiqiy bo'laklarga ajratish: har biri alohida keshlanadi va
        // faqat kerak bo'lganda yuklanadi — asosiy chat ekrani yengillashadi.
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-motion': ['framer-motion'],
          'vendor-redux': ['@reduxjs/toolkit', 'react-redux'],
          'vendor-virtual': ['@tanstack/react-virtual'],
        },
      },
    },
    commonjsOptions: {
      transformMixedEsModules: true, // ES va CommonJS aralash qatlamlarni to'g'irlaydi
    },
    // Ishlab chiqarishda xatolarni tezroq topish uchun kichik ogohlantirish chegarasi
    chunkSizeWarningLimit: 600,
  },
}));
