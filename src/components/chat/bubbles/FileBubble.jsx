// ==========================================
// FileBubble.jsx — Fayl/Hujjat xabari (Liquid Glass)
// ==========================================

import { useState, useCallback, memo } from 'react';
import { useSelector } from 'react-redux';
import {
  FileText, FileSpreadsheet, FileArchive,
  File, Download, CheckCircle2, Lock,
} from 'lucide-react';
import BaseBubble from './BaseBubble';
import { FormattedRichText } from './TextBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';
import { selectUser } from '../../../redux/authSlice';
import { formatFileSize } from '../../../utils/formatters';
import { formatBytes, showToast, triggerHaptic } from '../../../utils/notificationManager';

const getFileInfo = (mimeType = '', fileName = '') => {
  const mime = mimeType.toLowerCase();
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  if (mime.includes('pdf') || ext === 'pdf') {
    return {
      icon: FileText,
      color: 'text-red-600 dark:text-red-400',
      tint: 'bg-red-500/14 border-red-500/25',
      label: 'PDF',
    };
  }

  if (mime.includes('word') || mime.includes('document') || ['doc', 'docx'].includes(ext)) {
    return {
      icon: FileText,
      color: 'text-blue-600 dark:text-blue-400',
      tint: 'bg-blue-500/14 border-blue-500/25',
      label: 'DOC',
    };
  }

  if (mime.includes('excel') || mime.includes('spreadsheet') || ['xls', 'xlsx', 'csv'].includes(ext)) {
    return {
      icon: FileSpreadsheet,
      color: 'text-emerald-600 dark:text-emerald-400',
      tint: 'bg-emerald-500/14 border-emerald-500/25',
      label: 'XLS',
    };
  }

  if (mime.includes('text') || ext === 'txt') {
    return {
      icon: FileText,
      color: 'text-slate-600 dark:text-slate-300',
      tint: 'bg-slate-500/14 border-slate-500/25',
      label: 'TXT',
    };
  }

  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('archive') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)
  ) {
    return {
      icon: FileArchive,
      color: 'text-amber-600 dark:text-amber-400',
      tint: 'bg-amber-500/14 border-amber-500/25',
      label: 'ZIP',
    };
  }

  return {
    icon: File,
    color: 'text-neutral-600 dark:text-slate-300',
    tint: 'bg-black/6 dark:bg-white/10 border-black/10 dark:border-white/15',
    label: (ext || 'FILE').toUpperCase().slice(0, 4),
  };
};

const FileCard = memo(({ url, fileName, fileSize, mimeType, isMe, canDownload, onOpenViewer }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState('');

  const { icon: Icon, color, tint, label } = getFileInfo(mimeType, fileName ?? '');

  const handleDownload = useCallback(
    async (e) => {
      e.stopPropagation();
      if (!url || downloading) return;

      if (!canDownload) {
        showToast('Media yuklab olish ushbu guruhda taqiqlangan', 'error');
        return;
      }

      triggerHaptic('light');
      setDownloading(true);
      setProgressPct(0);
      setProgressText('0%');

      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Download failed');

        const total = Number(res.headers.get('content-length')) || fileSize || 0;
        let blob;

        if (res.body?.getReader) {
          const reader = res.body.getReader();
          const chunks = [];
          let loaded = 0;

          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            loaded += value.length;
            if (total > 0) {
              const pct = Math.min(100, Math.round((loaded / total) * 100));
              setProgressPct(pct);
              setProgressText(`${pct}% · ${formatBytes(loaded)}/${formatBytes(total)}`);
            } else {
              setProgressText(formatBytes(loaded));
            }
          }
          blob = new Blob(chunks, { type: mimeType || 'application/octet-stream' });
        } else {
          blob = await res.blob();
          setProgressPct(100);
        }

        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = fileName ?? 'fayl';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(href);

        setDownloaded(true);
        setTimeout(() => setDownloaded(false), 3000);
      } catch {
        showToast('Yuklab olishda xatolik yuz berdi', 'error');
      } finally {
        setDownloading(false);
        setProgressPct(0);
        setProgressText('');
      }
    },
    [url, downloading, canDownload, fileSize, mimeType, fileName]
  );

  const safeName = fileName || 'Nomsiz fayl';
  const metaText =
    downloading && progressText
      ? progressText
      : [fileSize ? formatFileSize(fileSize) : '', mimeType ? label : ''].filter(Boolean).join(' · ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpenViewer}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenViewer?.();
        }
      }}
      className="w-full max-w-[260px] sm:max-w-[320px] min-w-0 flex flex-col gap-1.5 py-0.5 cursor-pointer select-none group"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Liquid Glass fayl ikonkasi */}
        <div
          className={`shrink-0 w-11 h-11 rounded-[14px] border backdrop-blur-md flex flex-col items-center justify-center gap-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${
            isMe ? 'bg-white/18 border-white/30 text-white' : tint
          }`}
        >
          <Icon
            size={18}
            strokeWidth={1.9}
            className={isMe ? 'text-white' : color}
          />
          <span
            className={`text-[8px] font-bold uppercase tracking-wider leading-none ${
              isMe ? 'text-white/90' : color
            }`}
          >
            {label}
          </span>
        </div>

        {/* Fayl nomi va hajmi */}
        <div className="flex-1 flex flex-col gap-0.5 min-w-0">
          <span
            title={safeName}
            className={`text-[length:var(--msg-font-size)] font-semibold leading-snug truncate ${
              isMe ? 'text-white' : 'text-neutral-900 dark:text-white'
            }`}
          >
            {safeName}
          </span>
          <span
            className={`text-[11px] font-medium tabular-nums truncate ${
              isMe ? 'text-white/75' : 'text-neutral-500 dark:text-white/60'
            }`}
          >
            {metaText || 'Fayl'}
          </span>
        </div>

        {/* Liquid Glass yuklab olish kapsulasi */}
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          aria-label={canDownload ? 'Yuklab olish' : 'Yuklab olish taqiqlangan'}
          title={canDownload ? 'Yuklab olish' : 'Yuklab olish taqiqlangan'}
          className={[
            'shrink-0 w-9 h-9 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer',
            'transition-all duration-150 active:scale-90',
            isMe
              ? 'bg-white/20 hover:bg-white/30 border-white/32 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
              : 'bg-black/6 hover:bg-black/12 dark:bg-white/10 dark:hover:bg-white/18 border-black/10 dark:border-white/15 text-neutral-800 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]',
            downloading ? 'opacity-80 cursor-wait' : '',
          ].join(' ')}
        >
          {downloading ? (
            <svg className="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
              <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : downloaded ? (
            <CheckCircle2 size={16} className="text-emerald-400" />
          ) : canDownload ? (
            <Download size={15} />
          ) : (
            <Lock size={14} />
          )}
        </button>
      </div>

      {downloading && (
        <div
          className={`w-full h-1 rounded-full overflow-hidden ${
            isMe ? 'bg-white/20' : 'bg-black/10 dark:bg-white/15'
          }`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-150 ${
              isMe ? 'bg-white' : 'bg-[var(--accent)] dark:bg-[var(--accent-light)]'
            }`}
            style={{ width: `${progressPct || 12}%` }}
          />
        </div>
      )}
    </div>
  );
});

FileCard.displayName = 'FileCard';

const FileBubble = (props) => {
  const currentUser = useSelector(selectUser);
  const { message, groupSettings, onMentionClick, onHashtagClick } = props;
  const isMe = message?.user_id === currentUser?.id;
  const canDownload = groupSettings?.allow_download_media !== false;
  const [showViewer, setShowViewer] = useState(false);

  return (
    <>
      <BaseBubble {...props} isMe={isMe}>
        <FileCard
          url={message.file_url}
          fileName={message.file_name}
          fileSize={message.file_size}
          mimeType={message.mime_type}
          isMe={isMe}
          canDownload={canDownload}
          onOpenViewer={() => setShowViewer(true)}
        />
        {message.content && (
          <div
            className={`lg-msg-text pt-2.5 px-1 text-[length:var(--msg-font-size)] leading-[1.5] font-normal min-w-0 max-w-[min(78vw,360px)] sm:max-w-[380px] select-text ${
              isMe ? 'text-white/95' : 'text-neutral-900 dark:text-white/95'
            }`}
          >
            <FormattedRichText
              text={message.content}
              onMentionClick={onMentionClick}
              onHashtagClick={onHashtagClick}
              isOwn={isMe}
            />
          </div>
        )}
      </BaseBubble>

      <MediaViewerModal
        isOpen={showViewer}
        onClose={() => setShowViewer(false)}
        type="file"
        url={message.file_url}
        fileName={message.file_name || 'file'}
        mimeType={message.mime_type}
        canDownload={canDownload}
      />
    </>
  );
};

export default memo(FileBubble);