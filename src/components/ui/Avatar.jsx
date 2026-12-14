// ==========================================
// Avatar.jsx — Foydalanuvchi rasmi komponenti
// ==========================================
import { useState, useEffect } from 'react';

// Ismdan initials olish: "Ali Valiyev" → "AV"
const getInitials = (firstName = '', lastName = '') => {
  const f = firstName?.[0]?.toUpperCase() ?? '';
  const l = lastName?.[0]?.toUpperCase() ?? '';
  return f + l || '?';
};

// Ismdan rang hisoblash (har xil foydalanuvchi har xil rang)
const getAvatarColor = (userId = '') => {
  const colors = [
    'from-violet-500 to-purple-600',
    'from-blue-500 to-cyan-600',
    'from-emerald-500 to-teal-600',
    'from-orange-500 to-amber-600',
    'from-pink-500 to-rose-600',
    'from-indigo-500 to-blue-600',
    'from-teal-500 to-green-600',
    'from-red-500 to-orange-600',
  ];
  const index = userId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % colors.length;
  return colors[index];
};

// ==========================================
// ASOSIY AVATAR
// ==========================================
const Avatar = ({
  src = null,             // Rasm URL
  firstName = '',
  lastName = '',
  userId = '',            // Rang hisoblash uchun
  size = 'md',            // 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  isOnline = false,       // Online indicator
  isRound = true,         // false → kvadrat (guruh avatar)
  showRing = false,       // Profil modalidagi kabi gradient ramka (ring) yoqish
  className = '',
  onClick,
}) => {
  const sizes = {
    xs: { wrap: 'w-6 h-6',    text: 'text-[9px]',   dot: 'w-2 h-2 border' },
    sm: { wrap: 'w-8 h-8',    text: 'text-xs',      dot: 'w-2.5 h-2.5 border' },
    md: { wrap: 'w-10 h-10',  text: 'text-sm',      dot: 'w-3 h-3 border-2' },
    lg: { wrap: 'w-14 h-14',  text: 'text-lg',      dot: 'w-3.5 h-3.5 border-2' },
    xl: { wrap: 'w-24 h-24',  text: 'text-3xl',     dot: 'w-5 h-5 border-2' },
  };

  const s = sizes[size] ?? sizes.md;
  const gradient = getAvatarColor(userId || firstName);
  const initials = getInitials(firstName, lastName);
  const radius = isRound ? 'rounded-full' : 'rounded-xl';
  const isClickable = !!onClick;

  // Rasm 404/buzilgan bo'lsa avtomatik initiallarga qaytadi.
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => setImgFailed(false), [src]);
  const showImage = !!src && !imgFailed;

  const avatarContent = (
    <div
      className={[
        s.wrap, radius,
        'overflow-hidden select-none relative bg-neutral-200 dark:bg-neutral-800 shadow-sm',
        isClickable ? 'hover:opacity-95 transition-opacity' : '',
      ].join(' ')}
    >
      {showImage ? (
        <img
          src={src}
          alt={`${firstName} ${lastName}`}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center shadow-inner`}>
          <span className={`${s.text} font-extrabold text-white tracking-wider leading-none drop-shadow-sm`}>
            {initials}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={[
        'relative inline-flex shrink-0 items-center justify-center',
        isClickable ? 'cursor-pointer' : '',
        className,
      ].join(' ')}
      onClick={onClick}
    >
      {/* Agar showRing true bo'lsa, atrofida chiroyli gradient ramka paydo bo'ladi */}
      {showRing ? (
        <div className={`p-1 rounded-full bg-gradient-to-tr from-[var(--accent)] via-purple-500 to-pink-500 shadow-lg ${radius}`}>
          {avatarContent}
        </div>
      ) : (
        avatarContent
      )}

      {/* Online indicator */}
      {isOnline && (
        <span
          className={[
            'absolute -bottom-0.5 -right-0.5 z-10',
            s.dot,
            'rounded-full bg-green-500',
            'border-white dark:border-[#1c1c1e]',
            'shadow-sm ring-1 ring-green-400/40',
          ].join(' ')}
        />
      )}
    </div>
  );
};

// ==========================================
// GURUH AVATAR (bir nechta kichikcha)
// ==========================================
export const AvatarGroup = ({
  users = [],     // [{ id, first_name, last_name, avatar_url }]
  max = 3,        // Ko'pi bilan nechta ko'rsatilsin
  size = 'sm',
}) => {
  const visible = users.slice(0, max);
  const extra = users.length - max;

  const sizes = {
    xs: { wrap: 'w-5 h-5', overlap: '-ml-1.5', text: 'text-[8px]' },
    sm: { wrap: 'w-7 h-7', overlap: '-ml-2',   text: 'text-[10px]' },
    md: { wrap: 'w-9 h-9', overlap: '-ml-2.5', text: 'text-xs' },
  };
  const s = sizes[size] ?? sizes.sm;

  return (
    <div className="flex items-center">
      {visible.map((user, i) => (
        <div
          key={user.id ?? i}
          className={[s.wrap, 'rounded-full ring-2 ring-white dark:ring-[#1c1c1e] shadow-sm', i > 0 ? s.overlap : ''].join(' ')}
        >
          <Avatar
            src={user.avatar_url}
            firstName={user.first_name}
            lastName={user.last_name}
            userId={user.id}
            size={size}
          />
        </div>
      ))}

      {extra > 0 && (
        <div
          className={[
            s.wrap, s.overlap,
            'rounded-full ring-2 ring-white dark:ring-[#1c1c1e]',
            'bg-gradient-to-br from-neutral-600 to-neutral-700 flex items-center justify-center shadow-sm',
          ].join(' ')}
        >
          <span className={`${s.text} font-bold text-white leading-none`}>+{extra}</span>
        </div>
      )}
    </div>
  );
};

export default Avatar;