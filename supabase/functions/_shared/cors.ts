// supabase/functions/_shared/cors.ts
//
// Barcha Edge Function'lar uchun umumiy CORS sarlavhalari. Ilova turli
// manzillardan (localhost:5173 dasturlash paytida, production domeningiz)
// so'rov yuborishi mumkin bo'lgani uchun CORS ochiq qoldirilgan — funksiya
// o'zi ICHKARIDA Supabase JWT orqali autentifikatsiyani tekshiradi, shuning
// uchun bu xavfsiz (CORS shunchaki BRAUZER qaysi originlarga javobni
// o'qishga ruxsat berishini boshqaradi, o'zi bilan himoya bermaydi).
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
