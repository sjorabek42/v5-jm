// supabase/functions/getstream-token/index.ts
//
// Bu funksiya ikkita ishni bajaradi:
//   1) action: "token" (standart) — so'rovni yuborgan (Supabase orqali
//      autentifikatsiya qilingan) foydalanuvchining O'ZI uchun GetStream
//      Video foydalanuvchi tokenini generatsiya qiladi.
//   2) action: "ensure-user" — berilgan userId uchun GetStream'da profil
//      yozuvi mavjudligini kafolatlaydi (token QAYTARMAYDI). Bu qo'ng'iroq
//      boshlanishidan OLDIN "suhbatdosh" uchun chaqiriladi — chunki
//      GetStream'da qo'ng'iroqqa a'zo qilib bo'ladigan foydalanuvchi avval
//      "mavjud" bo'lishi kerak (masalan u ilovani ilk marta ochmagan bo'lsa
//      ham, unga qo'ng'iroq qilish ishlashi uchun).
//
// XAVFSIZLIK: GETSTREAM_API_SECRET faqat shu yerda, server tomonida
// ishlatiladi — hech qachon clientga (VITE_ prefiksli o'zgaruvchi sifatida)
// yuborilmaydi. Har bir so'rov Supabase JWT orqali tekshiriladi — faqat
// haqiqiy tizimga kirgan foydalanuvchilar token ola oladi, va faqat O'ZI
// uchun (boshqa birov nomidan token so'rab bo'lmaydi).
//
// Joylashtirish:
//   supabase secrets set GETSTREAM_API_KEY=<sizning API key>
//   supabase secrets set GETSTREAM_API_SECRET=<sizning API secret>
//   supabase functions deploy getstream-token
//
// (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY — bular har
// bir Edge Function uchun Supabase tomonidan AVTOMATIK taqdim etiladi,
// qo'lda sozlash shart emas.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from '../_shared/cors.ts';

const GETSTREAM_API_KEY = Deno.env.get('GETSTREAM_API_KEY') ?? '';
const GETSTREAM_API_SECRET = Deno.env.get('GETSTREAM_API_SECRET') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// ============================================================================
// JWT (HS256) — GetStream'ning kutgan aniq formati: header.payload.signature,
// hammasi base64url. Tashqi kutubxona shart emas — Deno'ning o'z Web Crypto
// API'si (crypto.subtle) yetarli va eng ishonchli yo'l (Node SDK'ning
// Deno-moslik nozikliklariga bog'liq bo'lib qolmaslik uchun ataylab shunday
// qilingan).
// ============================================================================

function base64url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signHS256(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return base64url(new Uint8Array(signature));
}

async function createStreamJWT(payload: Record<string, unknown>): Promise<string> {
  const headerEncoded = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadEncoded = base64url(JSON.stringify(payload));
  const unsigned = `${headerEncoded}.${payloadEncoded}`;
  const signature = await signHS256(unsigned, GETSTREAM_API_SECRET);
  return `${unsigned}.${signature}`;
}

/** Foydalanuvchiga beriladigan token — StreamVideoClient.connectUser() uchun. */
async function createUserToken(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return createStreamJWT({
    user_id: userId,
    iat: now,
    exp: now + 60 * 60 * 24, // 24 soat — client tokenProvider orqali avtomatik yangilanadi
  });
}

/** Server darajasidagi token — GetStream REST API'ga (masalan foydalanuvchi
 * yozuvini yaratish/yangilash uchun) to'g'ridan-to'g'ri so'rov yuborish uchun. */
async function createServerToken(): Promise<string> {
  return createStreamJWT({ server: true });
}

async function upsertStreamUser(userId: string, name: string, image: string | null): Promise<void> {
  const serverToken = await createServerToken();
  const res = await fetch(
    `https://video.stream-io-api.com/api/v2/users?api_key=${GETSTREAM_API_KEY}`,
    {
      method: 'POST',
      headers: {
        Authorization: serverToken,
        'stream-auth-type': 'jwt',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        users: {
          [userId]: {
            id: userId,
            role: 'user',
            name: name || 'Foydalanuvchi',
            ...(image ? { image } : {}),
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GetStream foydalanuvchi yozuvini yaratishda xatolik (${res.status}): ${text}`);
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================================================
// So'rovni qayta ishlash
// ============================================================================

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Faqat POST so\'rovlar qabul qilinadi' }, 405);
  }

  try {
    if (!GETSTREAM_API_KEY || !GETSTREAM_API_SECRET) {
      console.error('GETSTREAM_API_KEY yoki GETSTREAM_API_SECRET sozlanmagan (supabase secrets set orqali qo\'shing)');
      return jsonResponse({ error: 'Server konfiguratsiyasi to\'liq emas (GetStream kalitlari yo\'q)' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Avtorizatsiya headeri yo\'q' }, 401);
    }

    // Bu so'rovni YUBORGAN odam kimligini Supabase orqali tekshiramiz —
    // shu tufayli hech kim boshqa birovning nomidan token so'ray olmaydi.
    const supabaseAuthed = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await supabaseAuthed.auth.getUser();

    if (userError || !userData?.user) {
      return jsonResponse({ error: 'Yaroqsiz yoki tugagan sessiya' }, 401);
    }
    const currentUser = userData.user;

    // Profil ma'lumotlarini xavfsiz o'qish uchun service-role client
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const action = typeof body?.action === 'string' ? body.action : 'token';

    async function fetchDisplayName(userId: string): Promise<{ name: string; image: string | null }> {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('first_name, last_name, username, avatar_url')
        .eq('id', userId)
        .maybeSingle();

      const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
      return {
        name: fullName || profile?.username || 'Foydalanuvchi',
        image: profile?.avatar_url || null,
      };
    }

    if (action === 'ensure-user') {
      const targetUserId = body?.userId;
      if (!targetUserId || typeof targetUserId !== 'string') {
        return jsonResponse({ error: 'userId majburiy' }, 400);
      }

      const { name, image } = await fetchDisplayName(targetUserId);
      await upsertStreamUser(targetUserId, name, image);

      return jsonResponse({ ok: true });
    }

    // action === 'token' (standart holat): so'rovchining o'zi uchun
    const { name, image } = await fetchDisplayName(currentUser.id);
    await upsertStreamUser(currentUser.id, name, image);
    const token = await createUserToken(currentUser.id);

    return jsonResponse({
      token,
      apiKey: GETSTREAM_API_KEY,
      userId: currentUser.id,
      name,
      image,
    });
  } catch (err) {
    console.error('getstream-token funksiyasida xatolik:', err);
    const message = err instanceof Error ? err.message : 'Nomalum server xatoligi';
    return jsonResponse({ error: message }, 500);
  }
});
