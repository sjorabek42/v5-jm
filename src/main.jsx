import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';

import store from './redux/store';
import App   from './App';
import './index.css';


// Mavzuni birinchi render'dan OLDIN qo'llaymiz — aks holda bir zumga
// standart ko'k rang ko'rinib, keyin tanlangan rangga "sakrab" o'tardi.
try {
  const savedMode = localStorage.getItem('app_theme') || 'dark';
  const savedAccent = localStorage.getItem('app_accent_theme') || 'default';
  document.documentElement.classList.toggle('dark', savedMode === 'dark');
  document.documentElement.setAttribute('data-theme', savedAccent);
} catch { /* localStorage mavjud bolmasa jim otamiz */ }

// 🟢 QORA EKRAN O'RNIGA XATONI KO'RSATUVCHI QOPQON
// TUZATISH: ilgari bu yerda foydalanuvchiga to'g'ridan-to'g'ri qizil texnik
// xato matni (stack trace) ko'rsatilardi — "millionlab foydalanuvchi" uchun
// mo'ljallangan ilovada bu tushunarsiz va nomukammal ko'rinadi. Endi ilova
// uslubiga mos, do'stona ekran chiqadi (qayta yuklash tugmasi bilan);
// texnik tafsilotlar hali ham mavjud, lekin yig'ilgan holda — dasturchi
// kerak bo'lsa ochib ko'ra oladi, oddiy foydalanuvchini qo'rqitmaydi.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, showDetails: false };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    // Kelajakda bu yerga xato kuzatuv xizmati (Sentry va h.k.) ulanishi mumkin
    console.error('Ilova xatosi:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          background: '#000', color: '#fff', height: '100dvh', width: '100%',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          padding: '24px', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
          textAlign: 'center',
        }}>
          <div style={{
            width: '72px', height: '72px', borderRadius: '22px', marginBottom: '20px',
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px',
          }}>
            ⚠️
          </div>
          <h2 style={{ fontSize: '19px', fontWeight: 700, margin: 0 }}>Nimadir noto'g'ri ketdi</h2>
          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '14px', marginTop: '8px', maxWidth: '320px', lineHeight: 1.5 }}>
            Ilovada kutilmagan xatolik yuz berdi. Qayta yuklab ko'ring — odatda bu yordam beradi.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: '20px', padding: '11px 28px', borderRadius: '999px', border: 'none',
              background: 'var(--accent, #0a84ff)', color: '#fff', fontSize: '15px', fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Qayta yuklash
          </button>
          <button
            onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
            style={{
              marginTop: '14px', background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)',
              fontSize: '12.5px', cursor: 'pointer', textDecoration: 'underline',
            }}
          >
            {this.state.showDetails ? 'Texnik tafsilotlarni yashirish' : 'Texnik tafsilotlar'}
          </button>
          {this.state.showDetails && (
            <pre style={{
              fontSize: '11px', marginTop: '14px', background: 'rgba(255,255,255,0.04)', padding: '14px',
              borderRadius: '12px', whiteSpace: 'pre-wrap', color: 'rgba(255,255,255,0.55)',
              maxWidth: '480px', maxHeight: '200px', overflow: 'auto', textAlign: 'left',
            }}>
              {this.state.error?.toString()}
            </pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <ErrorBoundary>
        <App />
        {/* Bildirishnoma (Dynamic Island uslubi) endi App.jsx ichida
            <DynamicIslandToaster /> orqali render qilinadi — bu yerda
            eski to'rtburchak Toaster olib tashlandi, aks holda ikkitasi
            bir vaqtda chiqib qolardi. */}
      </ErrorBoundary>
    </Provider>
  </React.StrictMode>
);

// index.html'dagi statik "splash" ni React mount bo'lgach olib tashlaymiz
// (aks holda u doim eng tepada, hech narsani bosib bo'lmasdi)
const splash = document.getElementById('initial-splash');
if (splash) {
  splash.style.transition = 'opacity 0.25s ease-out';
  splash.style.opacity = '0';
  setTimeout(() => splash.remove(), 260);
}

// 🟢 SERVICE WORKER RO'YXATDAN O'TKAZISH (faqat production build'da)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('Service Worker ro\'yxatdan o\'tdi:', registration.scope);
      })
      .catch((error) => {
        console.error('Service Worker ro\'yxatdan o\'tishda xatolik:', error);
      });
  });
}
