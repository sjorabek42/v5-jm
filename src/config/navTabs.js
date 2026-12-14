import { Users, MessageCircle, Settings } from 'lucide-react';

// BottomNav (mobil) va SideRail (desktop) — ikkalasi ham shu bitta ro'yxatdan
// foydalanadi. Ilgari bu massiv faqat BottomNav.jsx ichida yozilgan edi;
// desktop paneli qo'shilganda uni ikkinchi marta qo'lda yozish kelajakda
// ikkalasi bir-biridan "og'ib ketishi" xavfini tug'dirar edi (masalan, biriga
// yangi bo'lim qo'shilib, ikkinchisi eskicha qolib ketishi mumkin edi).
export const NAV_TABS = [
  { id: 'contacts', path: '/contacts', label: 'Kontaktlar', Icon: Users },
  { id: 'chats', path: '/chats', label: 'Chatlar', Icon: MessageCircle },
  { id: 'settings', path: '/settings', label: 'Sozlamalar', Icon: Settings },
];

export default NAV_TABS;
