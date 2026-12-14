import React from 'react';
import { MapPin, Navigation } from 'lucide-react';
import BaseBubble from './BaseBubble';

/**
 * Joylashuv xabari — tashqi xarita kaliti (Google Maps API) kerak
 * bo'lmasligi uchun statik rasm o'rniga chiroyli karta + "Xaritada ochish"
 * tugmasi ko'rsatiladi (bosilganda Google Maps'ni yangi oynada ochadi).
 */
const LocationBubble = (props) => {
  const { message } = props;
  const loc = message.location || {};
  const mapsUrl = loc.lat && loc.lng ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : null;

  return (
    <BaseBubble {...props}>
      <button
        type="button"
        onClick={(e) => { if (mapsUrl) { e.stopPropagation(); window.open(mapsUrl, '_blank', 'noopener'); } }}
        className="block w-full text-left"
      >
        <div className="relative w-[230px] h-[130px] bg-gradient-to-br from-emerald-400/30 to-blue-500/30 flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 opacity-20" style={{
            backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }} />
          <div className="relative z-10 w-9 h-9 rounded-full bg-red-500 flex items-center justify-center shadow-lg ring-4 ring-white/40">
            <MapPin size={18} className="text-white" fill="white" />
          </div>
        </div>
        <div className="px-3.5 py-2.5 flex items-center gap-2">
          <Navigation size={14} className="opacity-70 shrink-0" />
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold truncate">{loc.label || 'Joylashuv'}</p>
            <p className="text-[11px] opacity-70">Xaritada ochish uchun bosing</p>
          </div>
        </div>
      </button>
    </BaseBubble>
  );
};

export default LocationBubble;
