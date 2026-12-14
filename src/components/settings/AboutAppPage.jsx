import React, { useState,useEffect } from 'react';
import { useSelector } from 'react-redux';
import { supabase } from '../../config/supabaseClient';
import {
  Lock, Bell, Smartphone, Palette, Info, ChevronRight, ChevronLeft,
  Loader2, KeyRound, Eye, EyeOff, ShieldCheck
} from 'lucide-react';
import SettingsSubHeader from './SettingsSubHeader';

const AboutAppPage = () => {
  const LOCAL_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0';
  
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null); // { version: string, available: boolean }
  
  // Hozirgi ishlatilayotgan versiyaning bazadagi ma'lumotlari
  const [currentInfo, setCurrentInfo] = useState({
    created_at: null,
    author: 'Yuklanmoqda...',
    company: 'Yuklanmoqda...'
  });

  // 1. Komponent yuklanganda joriy versiyaning ma'lumotlarini bazadan olish
  useEffect(() => {
    const fetchCurrentVersionDetails = async () => {
      try {
        const { data, error } = await supabase
          .from('versions')
          .select('created_at, author, company')
          .eq('version', LOCAL_VERSION)
          .maybeSingle(); // Agar topilmasa xato bermaydi, null qaytaradi

        if (error) throw error;

        if (data) {
          setCurrentInfo({
            created_at: data.created_at,
            author: data.author || 'Muallif topilmadi',
            company: data.company || 'Kompaniya topilmadi'
          });
        } else {
          // Agar LOCAL_VERSION bazada hali yo'q bo'lsa (default holat)
          setCurrentInfo({
            created_at: null,
            author: "Sattorov Jo'rabek",
            company: "JORA NET"
          });
        }
      } catch (err) {
        console.error("Joriy versiya ma'lumotlarini yuklashda xatolik:", err);
      }
    };

    fetchCurrentVersionDetails();
  }, [LOCAL_VERSION]);

  // 2. Yangilanishlarni tekshirish funksiyasi
  const checkUpdates = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase
        .from('versions')
        .select('version')
        .eq('active', true)
        .order('version', { ascending: false })
        .limit(1);

      if (error) throw error;

      // Xavfsiz tekshiruv: data mavjudligi va bo'sh emasligini aniqlaymiz
      if (data && data.length > 0) {
        const latestVersion = data[0].version;
        
        // Versiyalarni solishtirish (masalan: "2.1.0" > "2.0.9")
        const isUpdateAvailable = compareVersions(latestVersion, LOCAL_VERSION);
        
        setUpdateInfo({
          version: latestVersion,
          available: isUpdateAvailable
        });
      } else {
        setUpdateInfo({ version: LOCAL_VERSION, available: false });
      }
    } catch (err) {
      console.error("Yangilanishni tekshirishda xatolik:", err);
    } finally {
      setChecking(false);
    }
  };

  // Versiyalarni solishtirish logikasi
  const compareVersions = (latest, current) => {
    const lParts = latest.split('.').map(Number);
    const cParts = current.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
      if ((lParts[i] || 0) > (cParts[i] || 0)) return true;
      if ((lParts[i] || 0) < (cParts[i] || 0)) return false;
    }
    return false;
  };

  // Sanani chiroyli formatlash funksiyasi
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('uz-UZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return (
    <div className="space-y-4">
    <SettingsSubHeader title="Ilova haqida" />
      {/* Profil qismi */}
      <div className="flex flex-col items-center py-4">
        <img 
          className="w-16 h-16 rounded-2xl bg-[var(--accent)] flex items-center justify-center text-white font-black text-2xl mb-3 shadow-lg object-cover" 
          src="/icon-512.png" 
          alt="Logo" 
        />
        <p className="text-[17px] font-bold text-neutral-900 dark:text-white">Jora Messenger</p>
        <p className="text-[12.5px] text-neutral-400 dark:text-white/40 mt-0.5">
          Versiya {LOCAL_VERSION}
        </p>
      </div>

      {/* Ma'lumotlar ro'yxati (Bazadan olingan) */}
      <div className="rounded-2xl bg-neutral-50 dark:bg-white/5 divide-y divide-neutral-200 dark:divide-white/10 overflow-hidden">
        <div className="flex justify-between px-4 py-3">
          <span className="text-[13.5px] text-neutral-500 dark:text-white/50">Yaratilgan sanasi</span>
          <span className="text-[13.5px] font-medium text-neutral-900 dark:text-white">
            {formatDate(currentInfo.created_at)}
          </span>
        </div>
        <div className="flex justify-between px-4 py-3">
          <span className="text-[13.5px] text-neutral-500 dark:text-white/50">Kompaniya</span>
          <span className="text-[13.5px] font-medium text-neutral-900 dark:text-white">
            {currentInfo.company}
          </span>
        </div>
        <div className="flex justify-between px-4 py-3">
          <span className="text-[13.5px] text-neutral-500 dark:text-white/50">Muallif</span>
          <span className="text-[13.5px] font-medium text-neutral-900 dark:text-white">
            {currentInfo.author}
          </span>
        </div>
      </div>

      {/* Yangilanish tugmasi */}
      <button 
        onClick={checkUpdates}
        disabled={checking}
        className="w-full py-3 px-4 rounded-xl bg-[var(--accent)] text-white text-[14px] font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
      >
        {checking ? 'Tekshirilmoqda...' : 'Yangilanishni tekshirish'}
      </button>

      {/* Yangilanish topilganda chiqadigan Card */}
      {updateInfo && (
        <div className={`p-4 rounded-2xl border ${
          updateInfo.available 
            ? 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-500/30' 
            : 'bg-neutral-50 border-neutral-200 dark:bg-white/5 dark:border-white/10'
        }`}>
          <p className={`text-[13.5px] font-semibold ${
            updateInfo.available ? 'text-green-800 dark:text-green-300' : 'text-neutral-600 dark:text-neutral-400'
          }`}>
            {updateInfo.available 
              ? `Yangi versiya mavjud: ${updateInfo.version}` 
              : 'Siz eng so\'nggi versiyadan foydalanmoqdasiz'}
          </p>
          {updateInfo.available && (
             <p className="text-[12px] text-green-700/70 dark:text-green-300/60 mt-1">
               Iltimos, ilovani qayta yuklang yoki yangilang.
             </p>
          )}
        </div>
      )}
    </div>
  );
};

export default AboutAppPage;




