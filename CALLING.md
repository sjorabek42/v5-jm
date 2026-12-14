# Qo'ng'iroq tizimi — arxitektura qarori (ADR)

## Kontekst

Loyihada qo'ng'iroq funksiyasi uchun ketma-ket uchta yondashuv sinovdan
o'tkazilgan edi: **LiveKit** → **ZegoCloud** → **GetStream Video**. Har
birining qoldig'i kodda va `.env`da qolib ketgan, va ular BIR-BIRIGA ZID
edi:

- `ChatHeader.jsx` va `ActiveCallRoom.jsx` — `active_calls` jadvaliga yozar,
  chaqiruvni DARHOL "faol" deb belgilardi (jiringlash bosqichisiz).
- `PrivateCallModal.jsx` — butunlay boshqa, `calls` jadvaliga asoslangan,
  jiringlash-qabul qilish oqimini kutardi.
- `ActiveCallRoom.jsx` — xom `RTCPeerConnection` + `socket.io-client` orqali
  qo'lda WebRTC signalizatsiyasini amalga oshirishga urinar edi (bitta
  bepul, ishonchsiz Render.com demo serveriga bog'langan holda).
- `StreamCallManager.jsx` — GetStream uchun mo'ljallangan, lekin **bo'sh**
  fayl (hech qachon yozilmagan).
- `.env`da uchala provayderning kalitlari, jumladan `VITE_GETSTREAMIO_SECRET`
  — **xavfsiz emas**, chunki `VITE_` prefiksi uni to'g'ridan-to'g'ri client
  bundle'ga (har kim DevTools'da ko'radigan joyga) qo'shib qo'yardi.

Natija: qo'ng'iroq tugmasi guruh chatlarida ham ko'rinardi (kerak emas edi),
bosilganda ishonchsiz/nomuvofiq holatga tushardi, va umuman "qotib qolish"
tabiatiga ega edi.

## Qaror

**GetStream Video** — yagona, to'liq amalga oshirilgan provayder sifatida
tanlandi. Arxitektura ikki aniq qatlamga bo'lingan:

1. **GetStream Video SDK** — media transporti (WebRTC SFU, ulanish sifati,
   qurilma boshqaruvi, jiringlash holati). Bu qismni o'zimiz qayta yozish
   ("xom WebRTC" urinishi kabi) — aynan shu "qotib qolish" muammosining
   ildizi edi. GetStream buni professional darajada hal qiladi.
2. **Supabase Edge Function** (`getstream-token`) — token generatsiyasi VA
   foydalanuvchi ro'yxatdan o'tkazish. `GETSTREAM_API_SECRET` FAQAT shu
   yerda, server tomonida yashaydi.

Muhim soddalashtirish: **qo'ng'iroqning "kim kimga, jiringlayaptimi"
holatini alohida Supabase jadvalida saqlash shart emas** — GetStream'ning
o'z `useCalls()` react hook'i buni ALLAQACHON, ilova bo'ylab (qaysi
ekranda turishingizdan qat'iy nazar) reaktiv tarzda beradi. Shuning uchun
`active_calls`/`calls`/`call_participants` jadvallariga bog'liqlik
BUTUNLAY OLIB TASHLANDI — kamroq kod, kamroq nomuvofiqlik xavfi.

### Nega faqat 1:1 (guruh/kanalda qo'ng'iroq yo'q)

Aniq talab shunday edi. Texnik jihatdan ham to'g'ri qaror: guruh
qo'ng'iroqlari mutlaqo boshqa masshtablanish talablarini keltirib chiqaradi
(SFU'da N-tomonlama trafik, "kim admin" huquqlari, va h.k.) — buni hozircha
qo'shmaslik kodni oddiy va ishonchli saqlaydi.

## Arxitektura

```
App.jsx (AppLockWrapper)
  └─ GlobalCallLayer (lazy-loaded — GetStream SDK asosiy bundle'ni OG'IRLASHTIRMAYDI)
       ├─ <StreamVideo client={...}>                    ← useStreamVideoClient() orqali ulanadi
       │    ├─ CallContextBridge                         ← CallContext'ga startCall/hasActiveCall beradi
       │    │    └─ {children}  (butun ilovaning qolgan qismi — Routes va h.k.)
       │    └─ CallOrchestrator                          ← useCalls() bilan kuzatadi:
       │         ├─ RINGING  → <StreamCall><RingingCallOverlay/></StreamCall>
       │         └─ JOINED   → <StreamCall><ActiveCallRoom/> yoki <CallBar/></StreamCall>
       └─ (client tayyor bo'lmasa) {children} — providersiz, hech narsa bloklanmaydi

ChatHeader.jsx / ContactProfileModal.jsx
  └─ useCallActions()  ← contexts/CallContext.js (SDK IMPORTSIZ, YENGIL)
       └─ startCall(targetUserId, {video})
```

### Nega `CallContext` alohida qatlam sifatida bor

Birinchi versiyada `ChatHeader.jsx` GetStream hook'larini TO'G'RIDAN-TO'G'RI
import qilgan edi. Natija: production build'da GetStream SDK'ning ~520KB
qismi ChatHeader bilan BIRGA, ASOSIY (darhol yuklanadigan) bundle'ga qo'shilib
ketdi — garchi `GlobalCallLayer`ning o'zi to'g'ri lazy-load qilingan bo'lsa
ham! `contexts/CallContext.js` — bu muammoni hal qiladigan, SDK'dan mutlaqo
mustaqil, yupqa oraliq qatlam: og'ir SDK kodi FAQAT `GlobalCallLayer` ichida
qoladi, ChatHeader esa faqat shu yengil context orqali `startCall`ga kira
oladi.

**O'lchov natijasi:** asosiy bundle 83 KB da qoladi (avval xato bilan 697 KB
ga ko'tarilgan edi); GetStream SDK (~180 KB gzip) faqat foydalanuvchi
tizimga kirgach, orqa fonda, birinchi render'ni bloklamasdan yuklanadi.

## Oqim (qo'ng'iroq boshidan oxirigacha)

1. `ChatHeader`dagi qo'ng'iroq tugmasi — **faqat 1:1 chatda** (`isPrivate`
   tekshiruvi — ilgari bu yo'q edi, shuning uchun guruhda ham ko'rinardi).
2. `startCall(buddyId, {video:true})` → avval `ensureStreamUser(buddyId)`
   (Edge Function) — suhbatdosh ilovani hech qachon ochmagan bo'lsa ham,
   GetStream tizimida "mavjud" bo'lishini kafolatlaydi.
3. `client.call('default', uuid).getOrCreate({ring:true, video, data:{members}})`
   — GetStream'ning rasman tavsiya etadigan naqshi. Chaqiruvchi DARHOL
   `join()` qilmaydi — birinchi callee qabul qilgach, SDK chaqiruvchini
   AVTOMATIK ulaydi.
4. Ikkala tomonning `useCalls()`si ham (GlobalCallLayer orqali, ilova
   bo'ylab, qaysi ekranda bo'lishlaridan qat'iy nazar) `RINGING` holatini
   ko'radi → `RingingCallOverlay` chiqadi (`isCreatedByMe` orqali
   kiruvchi/chiquvchi farqlanadi).
5. Qabul qilinsa → `callingState` ikkala tomonda ham `JOINED`ga o'tadi →
   `ActiveCallRoom` (to'liq ekran) yoki kichraytirilgan bo'lsa `CallBar`.
6. Kimdir "Tark etish"ni bossa → `call.leave()`. 1:1 qo'ng'iroqda
   ikkinchi tomon yolg'iz qolganini aniqlasa (`participantCount <= 1`),
   1.5 soniyadan keyin AVTOMATIK o'zi ham chiqadi — oddiy telefon
   qo'ng'irog'i kabi "biri qo'ysa, tugaydi" hissi.

## Bilingan cheklovlar (halollik uchun)

- **Ilova to'liq YOPIQ bo'lganda qo'ng'iroq**: GetStream'ning o'zi buni
  qo'llab-quvvatlaydi (`client.addDevice()` + dashboard push sozlamalari),
  va kod shunga TAYYOR (`src/lib/getStream.js`dagi `registerPushDevice()`,
  hozircha FAOLLASHTIRILMAGAN — sizning Firebase/APN sozlashingizni kutadi).
  LEKIN: bu ilova **PWA**, native ilova emas — shuning uchun iOS'da
  chinakam "qulf ekrani ustida CallKit" tajribasi PRINSIPIAL JIHATDAN
  mumkin emas (Apple buni faqat native ilovalarga ruxsat beradi). Erishish
  mumkin bo'lgan eng yaxshi natija: oddiy Web Push bildirishnomasi (ilova
  yopiq bo'lsa ham keladi, `src/sw.js` buni "kiruvchi qo'ng'iroq" deb
  alohida ko'rsatadi) — bosilganda ilova ochiladi, GetStream qayta
  ulanadi, va `RingingCallOverlay` o'zi paydo bo'ladi.
- **Guruh qo'ng'iroqlari**: ataylab qo'shilmagan (talabga ko'ra). Kelajakda
  kerak bo'lsa, GetStream buni allaqachon qo'llab-quvvatlaydi (`members`
  ro'yxatiga ko'proq odam qo'shish) — lekin katta guruhlar uchun SFU
  yukini alohida ko'rib chiqish kerak bo'ladi.
- **Qo'ng'iroqlar tarixi / "o'tkazib yuborilgan qo'ng'iroq" ro'yxati**:
  hozircha yo'q. Talab qilinmagan edi, lekin GetStream'ning o'z call-ro'yxati
  API'si orqali keyinchalik qo'shish mumkin.

## Nega bunga shuncha vaqt/tekshiruv sarflandi

GetStream Video React SDK'ning aniq API'si (hook nomlari, `getOrCreate`
parametrlari, JWT formati, REST endpoint'lari) **o'rnatilgan paketning
haqiqiy TypeScript fayllaridan va rasmiy hujjatlaridan to'g'ridan-to'g'ri
tekshirilgan** — xotiradan taxmin qilinmagan. Video qo'ng'iroq — noto'g'ri
API taxminlari sokin ishlamay qolishga (yoki, battari, brauzerda xato
tashlashga) olib keladigan sohalardan biri, va buni jonli sinab ko'rish
imkoniyati bu muhitda yo'q edi — shuning uchun aniqlik ayniqsa muhim edi.
