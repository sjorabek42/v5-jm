import React, { useEffect, useState, useCallback, useMemo, memo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Search, UserPlus } from 'lucide-react';
import { selectUser } from '../redux/authSlice';
import {
  fetchContacts,
  selectContacts,
  selectContactsLoading,
  selectContactsInitialized
} from '../redux/contactsSlice';
import { supabase } from '../config/supabaseClient';
import Avatar from '../components/ui/Avatar';
import Loader from '../components/ui/Loader';
import ContactProfileModal from '../components/contacts/ContactProfileModal';
import AddContactModal from '../components/contacts/AddContactModal';
import { useTranslation } from '../i18n';

// Alifbo bo'yicha guruhlash (Algoritmik optimizatsiya)
const groupByLetter = (contacts) => {
  const groups = {};
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const name = c.saved_name || `${c.profile?.first_name ?? ''}`;
    const letter = (name[0] || '#').toUpperCase();
    if (!groups[letter]) groups[letter] = [];
    groups[letter].push(c);
  }
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
};

// Har bir kontakt elementini memoizatsiya qilish (Re-render resursini minimumga tushiradi)
const ContactItem = memo(({ contact, onSelect }) => {
  const name =
    contact.saved_name || `${contact.profile?.first_name ?? ''} ${contact.profile?.last_name ?? ''}`.trim();
  const [firstName, lastName] = name.split(' ');

  return (
    <button
      onClick={() => onSelect(contact)}
      className="w-full flex items-center gap-3 px-4 py-2.5 active:bg-neutral-100 dark:active:bg-white/5 
                 transition-colors text-left transform-gpu will-change-transform translate-z-0"
    >
      <Avatar
        src={contact.profile?.avatar_url}
        firstName={firstName}
        lastName={lastName}
        userId={contact.contact_user_id}
        size="md"
      />
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold text-neutral-900 dark:text-white truncate">
          {name}
        </p>
      </div>
    </button>
  );
});

ContactItem.displayName = 'ContactItem';

const ContactsPage = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);

  // Redux state-dan kontaktlarni olish
  const contacts = useSelector(selectContacts);
  const loading = useSelector(selectContactsLoading);
  const initialized = useSelector(selectContactsInitialized);

  const [search, setSearch] = useState('');
  const [selectedContact, setSelectedContact] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  // Ma'lumotlarni yuklash (Silent mode: Loader'siz fon rejimida)
  const refreshContacts = useCallback(
    (isSilent = true) => {
      if (!currentUser?.id) return;
      dispatch(fetchContacts({ userId: currentUser.id, isSilent }));
    },
    [currentUser?.id, dispatch]
  );

  // Dastlabki yuklash
  useEffect(() => {
    if (!currentUser?.id) return;
    // Agar Redux hali rejalashtirilmagan bo'lsa (birinchi marta kirish) - loader bilan, aksi holda fon rejimida sync
    refreshContacts(!initialized);
  }, [currentUser?.id, initialized, refreshContacts]);

  // Realtime Subscriptions (Fon rejimida xabarsiz va instant yangilash)
  useEffect(() => {
    if (!currentUser?.id) return undefined;

    const channel = supabase
      .channel(`my-contacts-realtime-${currentUser.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contacts', filter: `user_id=eq.${currentUser.id}` },
        () => {
          // Real-time o'zgarish bo'lganda Loader ko'rsatmasdan, ma'lumotlarni fonda yangilaydi
          refreshContacts(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, refreshContacts]);

  // Qidiruv va saralash
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => {
      const name = c.saved_name || `${c.profile?.first_name ?? ''} ${c.profile?.last_name ?? ''}`;
      return name.toLowerCase().includes(q);
    });
  }, [contacts, search]);

  const grouped = useMemo(() => groupByLetter(filtered), [filtered]);

  const handleSelectContact = useCallback((contact) => {
    setSelectedContact(contact);
  }, []);

  return (
    <div className="flex-1 flex flex-col min-h-0 transition-colors duration-300 transform-gpu">
      {/* Header & Search Bar */}
      <div className="px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-2 shrink-0 lg:max-w-2xl lg:mx-auto lg:w-full">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-[19px] font-bold text-neutral-900 dark:text-white">{t('contacts.title')}</h1>
          <button
            onClick={() => setAddOpen(true)}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 transition-colors transform-gpu active:scale-95"
          >
            <UserPlus size={18} />
          </button>
        </div>
        <div className="flex items-center gap-2 bg-neutral-100 dark:bg-white/5 rounded-2xl px-3.5 h-10">
          <Search size={15} className="text-neutral-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('contacts.search')}
            className="flex-1 bg-transparent outline-none text-[14px] text-neutral-900 dark:text-white placeholder:text-neutral-400"
          />
        </div>
      </div>

      {/* Contacts List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar pb-4 will-change-scroll transform-gpu overscroll-y-contain lg:max-w-2xl lg:mx-auto lg:w-full">
        {loading && !initialized ? (
          <Loader text={t('common.loading')} />
        ) : contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 px-8 text-center">
            <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-white/5 flex items-center justify-center">
              <UserPlus size={28} className="text-neutral-400" />
            </div>
            <p className="text-[14px] font-semibold text-neutral-600 dark:text-white/60">
              {t('contacts.empty')}
            </p>
            <button onClick={() => setAddOpen(true)} className="text-[13px] font-bold text-[var(--accent)]">
              {t('contacts.add')}
            </button>
          </div>
        ) : (
          grouped.map(([letter, items]) => (
            <div key={letter} className="transform-gpu">
              <p className="px-4 pt-3 pb-1 text-[11px] font-bold text-[var(--accent)] uppercase tracking-wide sticky top-0 bg-white/80 dark:bg-[#000000]/80 backdrop-blur-md z-10">
                {letter}
              </p>
              {items.map((c) => (
                <ContactItem
                  key={c.contact_user_id}
                  contact={c}
                  onSelect={handleSelectContact}
                />
              ))}
            </div>
          ))
        )}
      </div>

      {/* Modals */}
      <ContactProfileModal
        contact={selectedContact}
        onClose={() => setSelectedContact(null)}
        onRefresh={() => refreshContacts(true)}
      />
      <AddContactModal 
        isOpen={addOpen} 
        onClose={() => setAddOpen(false)} 
        onAdded={() => refreshContacts(true)} 
      />
    </div>
  );
};

export default memo(ContactsPage);