# `getstream-token` — Supabase Edge Function

GetStream Video uchun token generatsiya qiladi. `GETSTREAM_API_SECRET` — eng
maxfiy qiymat — **faqat shu yerda** ishlatiladi, clientga hech qachon
yuborilmaydi.

## 1. Bir martalik sozlash (sizning terminalingizda)

```bash
# Agar hali qilmagan bo'lsangiz:
npm install -g supabase
supabase login
supabase link --project-ref dswpheeugtozosdaguym
```

## 2. Sirlarni (secrets) qo'shish

GetStream dashboard'idagi (dashboard.getstream.io → App → sizning ilovangiz)
**API Key** va **Secret**'ni oling, so'ng:

```bash
supabase secrets set GETSTREAM_API_KEY=4zya8a3ye4g5
supabase secrets set GETSTREAM_API_SECRET=2gn6ycpme7syep6hcs4cfmabcr2mj3mvepf45cy328srpy6em3kc662grsxsesd8
```

> `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` —
> bularni QO'LDA qo'shish shart EMAS, Supabase har bir Edge Function'ga
> ularni avtomatik taqdim etadi.

## 3. Joylashtirish (deploy)

```bash
supabase functions deploy getstream-token
```

## 4. Tekshirish

```bash
curl -X POST \
  https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token \
  -H "Authorization: Bearer eyJhbGciOiJFUzI1NiIsImtpZCI6IjIzNDQ4NDk1LTAxMmEtNDUwNi1hYWE4LTY0Yzg2MGI0MzQxZiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2Rzd3BoZWV1Z3Rvem9zZGFndXltLnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiIyNzA2ZjllNS05YTRlLTQ0YTEtOGY0My01MjhiMmI4Y2JlNDQiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzg2NzY3ODQ0LCJpYXQiOjE3ODY3NjQyNDQsImVtYWlsIjoidGVzdEBqb3JhLm5ldCIsInBob25lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWxfdmVyaWZpZWQiOnRydWV9LCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImFhbCI6ImFhbDEiLCJhbXIiOlt7Im1ldGhvZCI6InBhc3N3b3JkIiwidGltZXN0YW1wIjoxNzg2NzY0MjQ0fV0sInNlc3Npb25faWQiOiIwNzY2NTYzOC1hYjY0LTRlMmMtYWQxYy1iMWQ3ZDdlYjM5Y2EiLCJpc19hbm9ueW1vdXMiOmZhbHNlfQ.CMV5Oq_IxErbESs6jnAdZ2aBj8ll2ZBCT4DU_WoiPTn2_8th4UH7NrBdJ8qhowtoWAuxmYSflPe7PhhpFZ9toQ" \
  -H "Content-Type: application/json" \
  -d '{"action":"token"}'
```
curl -X POST "https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token" -H "Authorization: Bearer eyJhbGciOiJFUzI1NiIsImtpZCI6IjIzNDQ4NDk1LTAxMmEtNDUwNi1hYWE4LTY0Yzg2MGI0MzQxZiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2Rzd3BoZWV1Z3Rvem9zZGFndXltLnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiIyNzA2ZjllNS05YTRlLTQ0YTEtOGY0My01MjhiMmI4Y2JlNDQiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzg2NzY3ODQ0LCJpYXQiOjE3ODY3NjQyNDQsImVtYWlsIjoidGVzdEBqb3JhLm5ldCIsInBob25lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWxfdmVyaWZpZWQiOnRydWV9LCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImFhbCI6ImFhbDEiLCJhbXIiOlt7Im1ldGhvZCI6InBhc3N3b3JkIiwidGltZXN0YW1wIjoxNzg2NzY0MjQ0fV0sInNlc3Npb25faWQiOiIwNzY2NTYzOC1hYjY0LTRlMmMtYWQxYy1iMWQ3ZDdlYjM5Y2EiLCJpc19hbm9ueW1vdXMiOmZhbHNlfQ.CMV5Oq_IxErbESs6jnAdZ2aBj8ll2ZBCT4DU_WoiPTn2_8th4UH7NrBdJ8qhowtoWAuxmYSflPe7PhhpFZ9toQ" -H "Content-Type: application/json" -d "{\"action\":\"token\"}"

Muvaffaqiyatli javob: `{ "token": "...", "apiKey": "...", "userId": "...", "name": "...", "image": null }`.

## Nima uchun ikkita "action" bor?

- `{"action":"token"}` (standart) — so'rovchining o'ziga GetStream token beradi va uni GetStream tizimida "mavjud foydalanuvchi" qilib qo'yadi (ismi/rasmi bilan).
- `{"action":"ensure-user","userId":"<uuid>"}` — token QAYTARMAYDI, faqat berilgan foydalanuvchi GetStream tizimida mavjudligini ta'minlaydi. Bu — kimgadir birinchi marta qo'ng'iroq qilinayotganda (ular hali ilovani ochib, o'z tokenini olmagan bo'lsa ham) chaqiriladi, aks holda GetStream ularni qo'ng'iroq a'zosi sifatida tanimasligi mumkin.

## Xavfsizlik eslatmasi

Bu funksiya HAR SAFAR so'rovchining Supabase JWT'sini tekshiradi
(`supabase.auth.getUser()`) — token faqat SO'ROVCHINING O'ZI uchun
beriladi, boshqa birov nomidan so'rab bo'lmaydi.
