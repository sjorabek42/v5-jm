# Jora Messenger

Zamonaviy, tezkor va xavfsiz chat ilovasi — React + Vite + Supabase asosida. Mobil (PWA) va desktop (Telegram Desktop uslubidagi split-view) uchun bitta kod bazasi.

## Tez boshlash

```bash
npm install
cp .env.example .env   # va o'z Supabase/GetStream qiymatlaringizni kiriting
npm run dev            # http://localhost:5173
npm run build           # production build → dist/
npm run preview         # build'ni lokal tekshirish
```

### Qo'ng'iroq (GetStream Video) — bir martalik sozlash

Batafsil arxitektura va oqim: **[CALLING.md](./CALLING.md)**.

```bash
# 1) dashboard.getstream.io'dan API Key + Secret oling, .env'ga API Key'ni qo'ying:
#    VITE_GETSTREAMIO_API_KEY=...   (Secret EMAS — Secret hech qachon .env'ga qo'yilmaydi)

# 2) Supabase Edge Function'ni joylashtiring (batafsil: supabase/functions/getstream-token/README.md)
supabase secrets set GETSTREAM_API_KEY=<api_key>
supabase secrets set GETSTREAM_API_SECRET=<api_secret>
supabase functions deploy getstream-token
```

## Tech stack

| Qatlam | Texnologiya |
|---|---|
| UI | React 18, Tailwind CSS 3, Framer Motion 10 (`m` + `LazyMotion(domMax)`) |
| Marshrutlash | React Router 7 |
| Holat (state) | Redux Toolkit |
| Backend | Supabase (Postgres + Auth + Realtime + Storage) |
| Qo'ng'iroqlar | GetStream Video (WebRTC SFU) + Supabase Edge Function (token) |
| Build | Vite 5, vite-plugin-pwa (`injectManifest` strategiyasi) |
| Ro'yxat virtualizatsiyasi | `@tanstack/react-virtual` |

## Arxitektura

### Papka strukturasi

```
src/
  components/
    layout/       # AppShell qatlami: MainShell, SideRail, BottomNav,
                   # ChatsShell, MasterDetailShell, NoChatSelected
    chat/          # Xabarlar, pufakchalar (bubbles/), input, header
    call/          # WebRTC qo'ng'iroq UI
    group/         # Guruh paneli, a'zolar
    settings/      # Sozlamalar bo'limlari
    games/         # Har biri alohida lazy-chunk (2048, Snake, CS16, ...)
    ui/            # Umumiy primitivlar (Avatar, Loader, Modal, ...)
  hooks/           # useIsDesktop, useLazyMount, useDocumentTitle, ...
  pages/           # Marshrut darajasidagi sahifalar
  redux/           # Slice'lar
  config/          # constants.js, navTabs.js, supabaseClient.js
  utils/           # Sof funksiyalar (formatters, webPush, ...)
```

`vite.config.js`da `@` → `src/` alias sozlangan (masalan `import X from '@/hooks/useIsDesktop'` ham ishlaydi, mavjud nisbiy importlar ham saqlanib qolgan — ikkalasi ham to'g'ri ishlaydi).

### Responsiv qobiq (mobil ↔ desktop)

Yagona breakpoint manbai: `hooks/useIsDesktop.js` (1024px, Tailwind'ning `lg:` bilan bir xil).

- **Mobil (< 1024px):** avvalgidek — bitta ekran, pastda `BottomNav`, sahifalar orasida "stack" navigatsiya. Dizayn shu rejimda **bir pikselga ham o'zgarmagan**.
- **Desktop (>= 1024px):** `MainShell` chapda `SideRail` (vertikal ikonka ustuni) ko'rsatadi. `/chats` bo'limi `ChatsShell` orqali `MasterDetailShell` ishlatadi — chatlar ro'yxati doimiy chap panelda, ochiq suhbat o'ng panelda (URL: `/chat/:groupId`, componentlar unmount bo'lmaydi, faqat almashadi). Xuddi shu `MasterDetailShell` `SettingsPage`da ham ishlatilgan (bo'limlar ro'yxati + tafsilot).

Yangi bo'lim/sahifa qo'shsangiz va u ham master-detail ko'rinishga muhtoj bo'lsa — `MasterDetailShell`ni qayta ishlating, alohida yozmang.

### Performance — nima uchun endi "qotmaydi"

1. **`MessageList` virtualizatsiyalangan** (`@tanstack/react-virtual`). Ilgari suhbatdagi HAR BIR xabar doim DOM'da edi (o'z drag-handler'lari bilan) — uzoq suhbatlarda bu asosiy "qotish" sababi edi. Endi faqat ekrandagi ~15-20 ta qator render qilinadi.
2. **Realtime obuna filtrlangan** (`hooks/useConversations.js`). Ilgari chat ro'yxati HAR QANDAY foydalanuvchining HAR QANDAY guruhidagi xabarini kuzatib, to'liq qayta so'rov yuborardi — millionlab foydalanuvchida bu server VA clientni birdek og'irlashtirardi. Endi faqat foydalanuvchining o'z guruhlari (`group_id=in.(...)` filtri) kuzatiladi, va ketma-ket kelgan xabarlar debounce qilinadi.
3. **Motion — `m` + `LazyMotion(domMax)` izchil.** Ilgari 63/64 fayl `motion`ni to'g'ridan-to'g'ri import qilardi (Lazy tizimini butunlay chetlab o'tib) — bu framer-motion'ning to'liq versiyasini bundle qilishga majburlardi. Endi hammasi bitta yengil yo'ldan boradi.
4. **Og'ir componentlar lazy.** `GroupSidebar`, `ActiveCallRoom`, `VideoNoteModal`, barcha 6 ta o'yin, va 4 ta ChatInput paneli (emoji/attachment/location/poll) endi FAQAT birinchi marta ochilganda yuklanadi (`hooks/useLazyMount.js` orqali — komponent doim "isOpen" propi bilan mount holida turishi kerak bo'lgan hollarda ham chunk kechiktiriladi, yopilish animatsiyasi buzilmaydi).
5. **PWA ikonkalari to'g'ri o'lchamda.** Ilgari "icon-192.png" kabi fayllar aslida kvadrat EMAS edi (butun marketing banneri, noto'g'ri hajmda) va 512px versiyasi 8.4MB edi. Hammasi qayta generatsiya qilindi — to'g'ri kvadrat, kichik hajmda (~350KB jami).

**Natija (production build o'lchamlari):**

| | Oldin | Keyin |
|---|---|---|
| Chat ekrani (`ChatPage` chunk) | 392 KB | 195 KB |
| `public/` (ikonkalar) | ~14.9 MB | ~800 KB |
| PWA offline keshlash | Faqat `/` sahifasi | Barcha JS/CSS (haqiqiy offline) |

### Liquid Glass dizayn tizimi

`src/index.css`da rasmiylashtirilgan: `.glass-thin` / `.glass` / `.glass-thick` uch darajasi (avvalgi `.apple-glass`/`.ios-blur`'ning aniq davomi — qiymatlar o'zgarmagan). `--accent-rgb` o'zgaruvchisi qo'shildi (avval yo'q edi — shuning uchun tanlangan mavzu rangidan qat'iy nazar, faol tab nurlanishi doim ko'k bo'lib qolardi; endi to'g'ri rangni oladi).

### Xavfsizlik

- `.env` endi `.gitignore`da (avval YO'Q edi — real Supabase/boshqa kalitlar repoga tushib qolishi mumkin edi).
- Ishlatilmayotgan `VITE_ZEGO_SERVER_SECRET` olib tashlandi (kodda hech qayerda ishlatilmagan edi, lekin bunday "server secret"ni umuman client bundle'ga qo'yish xavfli amaliyot — kelajakda kimdir shunchaki uni import qilib qo'ysa, ochiq API kaliti sizib chiqadi).
- Global DevTools/o'ng-click/copy bloklovchi kod olib tashlandi — bular HAQIQIY himoya bermasdi (PrintScreen'ni JS umuman to'xtata olmaydi; DevTools brauzer menyusi orqali baribir ochiladi), lekin oddiy foydalanuvchini (masalan o'zi yozgan xabarini nusxalay olmaslik) jazolardi. Xabar pufakchalarining o'zining maxsus "ushlab turish → nusxalash" menyusi bunga bog'liq emas, ishlashda davom etadi.
- Ilova fonga o'tganda ekranni xiralashtirish (haqiqiy maxfiylik xususiyati, Telegram/WhatsApp'dagi kabi) — **saqlab qolindi**.
- `vercel.json`ga asosiy xavfsizlik header'lari qo'shildi (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

### PWA

`vite-plugin-pwa` `injectManifest` strategiyasida ishlaydi — sizning custom `src/sw.js` (push bildirishnoma, share-target, SPA fallback) saqlanib qolgan, lekin endi Workbox har build'da haqiqiy JS/CSS fayllar ro'yxatini avtomatik unga "in'ektsiya" qiladi, ya'ni ilova birinchi ochilishdan keyin haqiqatan ham OFFLINE ishlaydi (avval faqat bosh sahifa keshlanardi).

### SEO

`index.html`ga meta teglar (description, Open Graph, Twitter Card, JSON-LD), `public/robots.txt`, `public/sitemap.xml` qo'shildi. Sarlavha (`document.title`) endi sahifa/suhbatga qarab dinamik yangilanadi va o'qilmagan xabarlar sonini ko'rsatadi.

**Muhim:** `public/sitemap.xml`dagi `REPLACE-WITH-YOUR-DOMAIN.example`ni haqiqiy domeningizga almashtiring.

## Keyingi bosqich uchun tavsiyalar (bu reponing chegarasidan tashqarida)

Bular **frontend kodini tahrirlash bilan hal qilib bo'lmaydigan**, backend/infratuzilma qarorlari — halollik yuzasidan alohida ta'kidlanadi:

1. **Qo'ng'iroq push (ilova yopiq holatda):** GetStream buni qo'llab-quvvatlaydi va kod tayyor (`registerPushDevice()` — `src/lib/getStream.js`), lekin Firebase/APN sozlanmagani uchun hozircha FAOLLASHTIRILMAGAN. Batafsil: [CALLING.md](./CALLING.md#bilingan-cheklovlar-halollik-uchun) — shu yerda PWA'ning iOS'dagi CallKit cheklovi ham halol tushuntirilgan.
2. **Guruh qo'ng'iroqlari** ataylab qo'shilmagan (aniq talabga ko'ra — guruh/kanalda faqat chat). GetStream buni allaqachon qo'llab-quvvatlaydi, kerak bo'lsa kelajakda qo'shish mumkin.
3. **Realtime miqyoslash:** `postgres_changes` filtri (shu loyihada qo'shilgan) katta yaxshilanish, lekin million darajasida chinakam miqyoslash uchun Supabase'ning Realtime Broadcast + Authorization arxitekturasiga (DB trigger orqali) o'tish tavsiya etiladi.
4. **Xabar push bildirishnomasi yetkazish** (qo'ng'iroqdan alohida — oddiy xabarlar uchun): klient tomoni VAPID kalit va Service Worker handler tayyor (`utils/webPush.js`), lekin haqiqiy push YUBORISH uchun serverda (Supabase Edge Function) VAPID **private** kalit bilan ishlaydigan qism hali yozilmagan.
5. **`/u/:username` ommaviy profil sahifasi:** haqiqiy SEO/link-preview uchun (ijtimoiy tarmoqda ulashganda to'g'ri sarlavha/rasm ko'rinishi) bu SPA'ga server-side rendering yoki bot-user-agent uchun edge-function orqali oldindan render qilish kerak bo'ladi — sof client-side marshrut bu muammoni to'liq hal qilmaydi.
