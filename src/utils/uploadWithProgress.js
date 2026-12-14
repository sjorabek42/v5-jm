import { supabase } from '../config/supabaseClient';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Supabase JS clientning standart storage.upload() progress (%) bermaydi —
 * fetch() so'rov tanasining yuborilish jarayonini kuzata olmaydi. Shuning
 * uchun XMLHttpRequest orqali to'g'ridan-to'g'ri Supabase Storage REST
 * endpointiga yuboramiz — bu esa xr.upload.onprogress orqali real vaqtda
 * necha foiz, necha KB/MB ketganini berish imkonini beradi (Telegram'dagi
 * kabi progress ko'rsatish uchun aynan shu kerak edi).
 */
export const uploadFileWithProgress = (path, file, onProgress, bucket = 'media') => {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        if (!token || !SUPABASE_URL) {
          // Zaxira yo'l: progresssiz, lekin baribir ishlaydi
          const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false });
          if (error) return reject(error);
          onProgress?.(file.size, file.size);
          return resolve(true);
        }

        const xhr = new XMLHttpRequest();
        const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`;
        xhr.open('POST', url, true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        if (SUPABASE_ANON_KEY) xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.setRequestHeader('x-upsert', 'false');

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) onProgress?.(e.loaded, e.total);
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.(file.size, file.size);
            resolve(true);
          } else {
            reject(new Error(`Fayl yuklashda xato (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Tarmoq xatosi — fayl yuklanmadi"));
        xhr.send(file);
      } catch (err) {
        reject(err);
      }
    })();
  });
};

export default uploadFileWithProgress;
