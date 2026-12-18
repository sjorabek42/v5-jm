// ==========================================
// FilesTab.jsx — Guruh fayllar ro'yxati (Liquid Glass)
// ==========================================

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  FileText,
  FileSpreadsheet,
  FileArchive,
  File,
  Music,
  Download,
  CheckCircle2,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../../../config/supabaseClient';
import { formatFileSize, formatMessageTime } from '../../../utils/formatters';
import { applyLiquidGlass } from '../../../utils/liquidGlass';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';
import MediaViewerModal from '../../ui/MediaViewerModal';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (GroupSidebar / MembersList / MediaTab)
// ==========================================

const LIQUID_PILL_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const LIQUID_CARD_CONFIG = {
  glassThickness: 66,
  bezelWidth: 20,
  ior: 1.56,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

const PAGE_SIZE = 30;

const resolveFileUrl = (rawUrl) => {
  const raw = (rawUrl || '').toString().trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(raw)) return raw;
  try {
    const { data } = supabase.storage.from('media').getPublicUrl(raw);
    return data?.publicUrl || raw;
  } catch {
    return raw;
  }
};

const getExtension = (name = '') => {
  const clean = name.trim();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  return clean.slice(dotIdx + 1).toLowerCase();
};

// ---- Fayl turi bo'yicha ikonka va rang ----
const getFileStyle = (mime = '', name = '', messageType = '') => {
  const mType = (mime || '').toLowerCase();
  const ext = getExtension(name);

  if (
    messageType === 'audio' ||
    mType.startsWith('audio/') ||
    ['mp3', 'm4a', 'wav', 'ogg', 'opus', 'aac', 'flac'].includes(ext)
  ) {
    return {
      Icon: Music,
      color: 'text-purple-600 dark:text-purple-400',
      boxCls: 'bg-purple-500/12 border-purple-500/20',
      label: ext && ext.length <= 4 ? ext.toUpperCase() : 'MP3',
    };
  }
  if (mType.includes('pdf') || ext === 'pdf') {
    return {
      Icon: FileText,
      color: 'text-rose-600 dark:text-rose-400',
      boxCls: 'bg-rose-500/12 border-rose-500/20',
      label: 'PDF',
    };
  }
  if (
    mType.includes('word') ||
    mType.includes('document') ||
    ['doc', 'docx', 'rtf', 'odt'].includes(ext)
  ) {
    return {
      Icon: FileText,
      color: 'text-[var(--accent)]',
      boxCls: 'bg-[var(--accent)]/12 border-[var(--accent)]/22',
      label: ext && ext.length <= 4 ? ext.toUpperCase() : 'DOC',
    };
  }
  if (
    mType.includes('excel') ||
    mType.includes('spreadsheet') ||
    ['xls', 'xlsx', 'csv', 'ods'].includes(ext)
  ) {
    return {
      Icon: FileSpreadsheet,
      color: 'text-emerald-600 dark:text-emerald-400',
      boxCls: 'bg-emerald-500/12 border-emerald-500/20',
      label: ext && ext.length <= 4 ? ext.toUpperCase() : 'XLS',
    };
  }
  if (
    mType.includes('presentation') ||
    mType.includes('powerpoint') ||
    ['ppt', 'pptx', 'odp'].includes(ext)
  ) {
    return {
      Icon: FileText,
      color: 'text-orange-600 dark:text-orange-400',
      boxCls: 'bg-orange-500/12 border-orange-500/20',
      label: ext && ext.length <= 4 ? ext.toUpperCase() : 'PPT',
    };
  }
  if (
    mType.includes('zip') ||
    mType.includes('rar') ||
    mType.includes('compressed') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)
  ) {
    return {
      Icon: FileArchive,
      color: 'text-amber-600 dark:text-amber-400',
      boxCls: 'bg-amber-500/12 border-amber-500/22',
      label: ext && ext.length <= 4 ? ext.toUpperCase() : 'ZIP',
    };
  }

  return {
    Icon: File,
    color: 'text-neutral-600 dark:text-white/65',
    boxCls: 'bg-black/[0.05] dark:bg-white/[0.08] border-black/[0.07] dark:border-white/[0.12]',
    label: ext && ext.length <= 4 ? ext.toUpperCase() : 'FAYL',
  };
};

// ===========================================================================
// LIQUID CAPSULE WRAPPER
// ===========================================================================

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_PILL_CONFIG,
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, config);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, [config]);

  const handlePointerEnter = useCallback(
    (e) => {
      onPointerEnter?.(e);
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      rectRef.current = {
        left: rect.left,
        top: rect.top,
        scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
        scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
      };
    },
    [onPointerEnter]
  );

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
      ptRef.current = { x: e.clientX, y: e.clientY };
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const pt = ptRef.current;
          const glow = glowRef.current;
          if (!pt || !glow) return;
          const { left, top, scaleX, scaleY } = rectRef.current;
          const lx = (pt.x - left) * scaleX;
          const ly = (pt.y - top) * scaleY;
          glow.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
          glow.style.opacity = '1';
        });
      }
    },
    [onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      onPointerLeave?.(e);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ptRef.current = null;
      if (glowRef.current) glowRef.current.style.opacity = '0';
    },
    [onPointerLeave]
  );

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

// ===========================================================================
// SKELETON
// ===========================================================================

const ListSkeleton = () => (
  <div className="px-3 pt-1 pb-2">
    <LiquidCapsule
      config={LIQUID_CARD_CONFIG}
      radius={22}
      className="relative w-full rounded-[22px] overflow-hidden"
    >
      <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-3.5 py-3">
            <div className="w-10 h-10 rounded-[13px] bg-black/[0.06] dark:bg-white/[0.07] animate-pulse shrink-0" />
            <div className="flex-1 flex flex-col gap-1.5">
              <div className="h-3.5 w-3/4 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
              <div className="h-2.5 w-1/3 rounded-full bg-black/[0.045] dark:bg-white/[0.05] animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </LiquidCapsule>
  </div>
);

// ===========================================================================
// BITTA FAYL QATORI (bitta umumiy Liquid karta ichida — mobile FPS uchun yengil)
// ===========================================================================

const FileRow = memo(({ item, canDownload = true, onOpen }) => {
  const [downloading, setDownloading] = useState(false);
  const [done, setDone] = useState(false);
  const doneTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(doneTimerRef.current), []);

  const fileName = item.file_name || 'Nomsiz fayl';
  const resolvedUrl = resolveFileUrl(item.file_url);
  const { Icon, color, boxCls, label } = getFileStyle(
    item.mime_type,
    fileName,
    item.message_type
  );

  const handleDownload = useCallback(
    async (e) => {
      e.stopPropagation();
      if (!canDownload || downloading || !resolvedUrl) return;

      triggerHaptic?.('light');
      setDownloading(true);
      try {
        const res = await fetch(resolvedUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const blob = await res.blob();
        const objectUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

        setDone(true);
        triggerHaptic?.('success');
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = setTimeout(() => setDone(false), 2500);
      } catch (err) {
        console.error('Faylni yuklab olishda xatolik:', err);
        showToast("Faylni yuklab bo'lmadi", 'error');
      } finally {
        setDownloading(false);
      }
    },
    [canDownload, downloading, resolvedUrl, fileName]
  );

  const sizeText = item.file_size > 0 ? formatFileSize(item.file_size) : '';
  const timeText = item.created_at ? formatMessageTime(item.created_at) : '';
  const metaText = [sizeText, timeText].filter(Boolean).join(' · ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        triggerHaptic?.('light');
        onOpen(item);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerHaptic?.('light');
          onOpen(item);
        }
      }}
      className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/[0.035] dark:hover:bg-white/[0.055] active:bg-black/[0.06] dark:active:bg-white/[0.09] transition-colors cursor-pointer outline-none focus-visible:bg-black/[0.05] dark:focus-visible:bg-white/[0.08]"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {/* Fayl turi belgisi */}
      <div
        className={`shrink-0 w-10 h-10 rounded-[13px] border flex flex-col items-center justify-center gap-[1px] ${boxCls}`}
      >
        <Icon size={15.5} className={color} strokeWidth={2} />
        <span className={`text-[7.5px] font-bold uppercase tracking-wide leading-none ${color} opacity-85`}>
          {label}
        </span>
      </div>

      {/* Nomi va ma'lumot */}
      <div className="flex-1 min-w-0">
        <p
          title={fileName}
          className="text-[14px] font-semibold text-neutral-900 dark:text-white truncate leading-snug"
        >
          {fileName}
        </p>
        {metaText && (
          <p className="text-[11.5px] font-medium text-neutral-600 dark:text-white/55 mt-0.5 truncate tabular-nums">
            {metaText}
          </p>
        )}
      </div>

      {/* Yuklab olish tugmasi */}
      {canDownload && resolvedUrl && (
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          aria-label={`${fileName} yuklab olish`}
          title="Yuklab olish"
          className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-neutral-500 dark:text-white/55 hover:text-[var(--accent)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] active:scale-90 transition-all bg-transparent border-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          {downloading ? (
            <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
          ) : done ? (
            <CheckCircle2 size={16.5} className="text-emerald-500" />
          ) : (
            <Download size={16} strokeWidth={2.2} />
          )}
        </button>
      )}
    </div>
  );
});

FileRow.displayName = 'FileRow';

// ===========================================================================
// ASOSIY KOMPONENT
// ===========================================================================

const FilesTab = ({ groupId, canDownload = true }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [selectedItem, setSelectedItem] = useState(null);

  const requestIdRef = useRef(0);

  const loadFiles = useCallback(
    async (startOffset = 0) => {
      if (!groupId) {
        setItems([]);
        setHasMore(false);
        setOffset(0);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const reqId = ++requestIdRef.current;
      const isInitial = startOffset === 0;

      if (isInitial) {
        setLoading(true);
        setLoadError(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const { data, error } = await supabase
          .from('messages')
          .select('id, file_url, file_name, file_size, mime_type, message_type, created_at')
          .eq('group_id', groupId)
          .eq('is_deleted_for_all', false)
          .in('message_type', ['file', 'audio'])
          .order('created_at', { ascending: false })
          .range(startOffset, startOffset + PAGE_SIZE - 1);

        if (reqId !== requestIdRef.current) return;
        if (error) throw error;

        const rawRows = data ?? [];
        const validRows = rawRows.filter((row) => Boolean(row?.file_url));

        setItems((prev) => (isInitial ? validRows : [...prev, ...validRows]));
        setOffset(startOffset + rawRows.length);
        setHasMore(rawRows.length === PAGE_SIZE);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        console.error('FilesTab yuklashda xatolik:', err);
        if (isInitial) {
          setLoadError(true);
          setItems([]);
          setHasMore(false);
        } else {
          showToast("Keyingi fayllarni yuklab bo'lmadi", 'error');
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [groupId]
  );

  useEffect(() => {
    setSelectedItem(null);
    setOffset(0);
    setHasMore(false);
    loadFiles(0);
    return () => {
      requestIdRef.current += 1;
    };
  }, [groupId, loadFiles]);

  const canPortal = typeof document !== 'undefined';

  if (loading && items.length === 0) {
    return <ListSkeleton />;
  }

  if (loadError) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-12 px-4 flex flex-col items-center justify-center gap-3 text-center"
        >
          <AlertCircle size={24} strokeWidth={2} className="relative z-10 text-rose-500/90" />
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-700 dark:text-white/75">
            Fayllarni yuklab bo&apos;lmadi
          </p>
          <button
            type="button"
            onClick={() => loadFiles(0)}
            className="relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)]/14 text-[var(--accent)] text-[12.5px] font-semibold border border-[var(--accent)]/25 cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw size={13.5} strokeWidth={2.4} />
            <span>Qayta urinish</span>
          </button>
        </LiquidCapsule>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-14 px-4 flex flex-col items-center justify-center gap-2.5 text-center"
        >
          <span className="relative z-10 w-12 h-12 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.1] flex items-center justify-center text-neutral-500 dark:text-white/45">
            <File size={21} strokeWidth={2} />
          </span>
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-600 dark:text-white/60">
            Fayllar yo&apos;q
          </p>
        </LiquidCapsule>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2">
      {/* Bitta ixcham Liquid Glass ro'yxat kartasi */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={22}
        className="relative w-full rounded-[22px] overflow-hidden"
      >
        <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {items.map((item) => (
            <FileRow
              key={item.id}
              item={item}
              canDownload={canDownload}
              onOpen={setSelectedItem}
            />
          ))}
        </div>
      </LiquidCapsule>

      {/* Ko'proq ko'rish pill */}
      {hasMore && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_PILL_CONFIG}
          radius={999}
          whileTap={{ scale: 0.96 }}
          disabled={loadingMore}
          onClick={() => {
            triggerHaptic?.('light');
            loadFiles(offset);
          }}
          className="self-center h-10 px-5 mt-0.5 rounded-full flex items-center justify-center gap-2 text-[12.5px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          <span className="relative z-10 flex items-center gap-1.5">
            {loadingMore ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <span>Ko&apos;proq ko&apos;rish</span>
            )}
          </span>
        </LiquidCapsule>
      )}

      {/* Bitta umumiy MediaViewerModal -> Portal bilan document.body ga chiqariladi */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {selectedItem && (
              <div className="relative z-[1300]">
                <MediaViewerModal
                  isOpen={Boolean(selectedItem)}
                  onClose={() => setSelectedItem(null)}
                  type="file"
                  url={resolveFileUrl(selectedItem.file_url)}
                  fileName={selectedItem.file_name || 'file'}
                  mimeType={selectedItem.mime_type}
                  canDownload={canDownload}
                />
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default memo(FilesTab);