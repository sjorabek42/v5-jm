// ==========================================
// MediaTab.jsx — Rasmlar va Videolar galereyasi
// ==========================================

import { useState, useEffect } from 'react';
import { supabase } from '../../../config/supabaseClient';
import { Play, X, ChevronLeft, ChevronRight, Download, ZoomIn } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';
import { formatMessageTime } from '../../../utils/formatters';
import MediaViewerModal from '../../ui/MediaViewerModal';

const Lightbox = ({ items, startIndex, onClose, canDownload = true }) => {
  const item = items[startIndex];
  if (!item) return null;
  const isVideo = item.message_type === 'video';

  return (
    <MediaViewerModal
      isOpen={Boolean(item)}
      onClose={onClose}
      type={isVideo ? 'video' : 'image'}
      url={item.file_url}
      fileName={item.file_name || (isVideo ? 'video.mp4' : 'image.jpg')}
      mimeType={item.mime_type}
      canDownload={canDownload}
      caption={item.content}
    />
  );
};

// ==========================================
// SKELETON
// ==========================================
const GridSkeleton = () => (
  <div className="grid grid-cols-3 gap-0.5 p-0.5">
    {Array.from({ length: 12 }).map((_, i) => (
      <div key={i} className="aspect-square bg-neutral-200 dark:bg-white/6 animate-pulse transition-colors" />
    ))}
  </div>
);

// ==========================================
// ASOSIY KOMPONENT
// ==========================================
const MediaTab = ({ groupId, canDownload = true }) => {
  const [items, setItems]       = useState([]);
  const [isLoading, setLoading] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  useEffect(() => {
    if (!groupId) return;
    const fetch = async () => {
      setLoading(true);
      const { data } = await supabase
        .from('messages')
        .select('id, file_url, file_name, message_type, created_at, mime_type')
        .eq('group_id', groupId)
        .eq('is_deleted_for_all', false)
        .in('message_type', ['image', 'video'])
        .order('created_at', { ascending: false })
        .limit(120);

      setItems(data ?? []);
      setLoading(false);
    };
    fetch();
  }, [groupId]);

  if (isLoading) return <GridSkeleton />;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <div className="w-14 h-14 rounded-full bg-neutral-100 dark:bg-white/5 flex items-center justify-center transition-colors">
          <ZoomIn size={22} className="text-neutral-400 dark:text-slate-600 transition-colors" />
        </div>
        <p className="text-sm text-neutral-500 dark:text-slate-500 transition-colors">Rasm va video yo'q</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-0.5">
        {items.map((item, idx) => {
          const isVideo = item.message_type === 'video';
          return (
            <button
              key={item.id}
              onClick={() => setLightboxIdx(idx)}
              className="relative aspect-square overflow-hidden bg-neutral-100 dark:bg-white/5 group transition-colors"
            >
              {isVideo ? (
                <>
                  <video
                    src={item.file_url}
                    className="w-full h-full object-cover"
                    preload="metadata"
                    muted
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/40 transition-colors">
                    <div className="w-9 h-9 rounded-full bg-black/50 flex items-center justify-center">
                      <Play size={16} fill="white" className="text-white ml-0.5" />
                    </div>
                  </div>
                </>
              ) : (
                <img
                  src={item.file_url}
                  alt={item.file_name ?? ''}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  draggable={false}
                  onContextMenu={(e) => !canDownload && e.preventDefault()}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {lightboxIdx !== null && (
          <Lightbox
            items={items}
            startIndex={lightboxIdx}
            onClose={() => setLightboxIdx(null)}
            canDownload={canDownload}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export default MediaTab;