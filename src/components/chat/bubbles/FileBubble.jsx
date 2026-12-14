// ==========================================
// FileBubble.jsx — Fayl/Hujjat xabari
// ==========================================
// - Fayl turi bo'yicha ikonka (PDF, Word, Excel, ZIP va h.k.)
// - Fayl nomi (truncate bilan)
// - Hajmi va MIME type
// - Yuklab olish tugmasi
// - BaseBubble wrapper
// ==========================================

import { useState } from 'react';
import { useSelector } from 'react-redux';
import {
  FileText, FileSpreadsheet, FileArchive,
  File, Download, CheckCircle2, Lock,
} from 'lucide-react';
import BaseBubble from './BaseBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';
import { formatFileSize, truncateText } from '../../../utils/formatters';
import { formatBytes, showToast } from '../../../utils/notificationManager';

// ==========================================
// YORDAMCHI: MIME type bo'yicha ikonka va rang
// ==========================================
const getFileInfo = (mimeType = '', fileName = '') => {
  const mime = mimeType.toLowerCase();
  const ext  = fileName.split('.').pop()?.toLowerCase() ?? '';

  // PDF
  if (mime.includes('pdf') || ext === 'pdf') {
    return {
      icon: FileText,
      color: 'text-red-500 dark:text-red-400',
      bg:    'bg-red-500/10 dark:bg-red-500/15',
      label: 'PDF',
    };
  }

  // Word
  if (
    mime.includes('word') ||
    mime.includes('document') ||
    ['doc', 'docx'].includes(ext)
  ) {
    return {
      icon: FileText,
      color: 'text-blue-600 dark:text-blue-400',
      bg:    'bg-blue-500/10 dark:bg-blue-500/15',
      label: 'Word',
    };
  }

  // Excel
  if (
    mime.includes('excel') ||
    mime.includes('spreadsheet') ||
    ['xls', 'xlsx', 'csv'].includes(ext)
  ) {
    return {
      icon: FileSpreadsheet,
      color: 'text-green-600 dark:text-green-400',
      bg:    'bg-green-500/10 dark:bg-green-500/15',
      label: 'Excel',
    };
  }

  // Matn
  if (mime.includes('text') || ext === 'txt') {
    return {
      icon: FileText,
      color: 'text-neutral-500 dark:text-slate-300',
      bg:    'bg-neutral-500/10 dark:bg-slate-500/15',
      label: 'TXT',
    };
  }

  // Arxiv
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('archive') ||
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)
  ) {
    return {
      icon: FileArchive,
      color: 'text-amber-600 dark:text-amber-400',
      bg:    'bg-amber-500/10 dark:bg-amber-500/15',
      label: 'Arxiv',
    };
  }

  // Boshqa
  return {
    icon: File,
    color: 'text-neutral-400 dark:text-slate-400',
    bg:    'bg-neutral-500/5 dark:bg-slate-500/10',
    label: ext.toUpperCase() || 'Fayl',
  };
};

// ==========================================
// FAYL PLAYER (ichki komponent)
// ==========================================
const FilePlayer = ({ url, fileName, fileSize, mimeType, isMe, canDownload }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded]   = useState(false);
  const [progressText, setProgressText] = useState('');

  const { icon: Icon, color, bg, label } = getFileInfo(mimeType, fileName ?? '');

  // TUZATILDI: avval yuklab olish jarayonida hech qanday % / KB-MB
  // ko'rsatilmasdi — faqat indeterminat spinner aylanardi, foydalanuvchi
  // qancha ketganini bilmasdi. Endi ReadableStream orqali real progressni
  // KB/MB va % da ko'rsatadi (Telegram'dagi kabi).
  const handleDownload = async (e) => {
    e.stopPropagation();
    if (!url || downloading) return;

    if (!canDownload) {
      showToast("Media yuklab olish ushbu guruhda taqiqlangan", 'error');
      return;
    }

    setDownloading(true);
    setProgressText('0%');
    try {
      const res = await fetch(url);
      const total = Number(res.headers.get('content-length')) || fileSize || 0;
      let loaded = 0;
      const reader = res.body.getReader();
      const chunks = [];

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        if (total) {
          setProgressText(`${Math.round((loaded / total) * 100)}% · ${formatBytes(loaded)}/${formatBytes(total)}`);
        } else {
          setProgressText(formatBytes(loaded));
        }
      }

      const blob = new Blob(chunks);
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = fileName ?? 'fayl';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(href);

      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 3000);
    } catch (err) {
      showToast('Yuklab olishda xatolik yuz berdi', 'error');
    } finally {
      setDownloading(false);
      setProgressText('');
    }
  };

  const displayName = truncateText(fileName ?? 'Nomsiz fayl', 28);

  // ---- Oq va Qora rejim foni va matnlariga to'liq moslashuv ----
  const metaColor   = isMe ? 'text-white/60' : 'text-neutral-500 dark:text-slate-500';
  const nameColor   = isMe ? 'text-white/95' : 'text-neutral-900 dark:text-slate-100';
  const btnBg       = isMe
    ? 'bg-white/15 hover:bg-white/25 text-white'
    : 'bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 text-neutral-700 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white';

  const [showViewer, setShowViewer] = useState(false);

  return (
    <div
      onClick={() => setShowViewer(true)}
      className="px-3 pt-2.5 pb-0 min-w-[220px] max-w-[280px] transition-colors duration-300 cursor-pointer"
    >
      <MediaViewerModal
        isOpen={showViewer}
        onClose={() => setShowViewer(false)}
        type="file"
        url={url}
        fileName={fileName || 'file'}
        mimeType={mimeType}
        canDownload={canDownload}
      />
      <div className="flex items-center gap-3">

        {/* ---- Fayl ikonkasi ---- */}
        <div className={`shrink-0 w-11 h-11 rounded-xl ${bg} flex flex-col items-center justify-center gap-0.5 transition-colors duration-300`}>
          <Icon size={18} className={`${color} transition-colors duration-300`} strokeWidth={1.8} />
          <span className={`text-[8px] font-bold uppercase tracking-wide ${color} opacity-80 transition-colors duration-300`}>
            {label}
          </span>
        </div>

        {/* ---- Matn qismi ---- */}
        <div className="flex-1 flex flex-col gap-0.5 min-w-0">
          <span
            className={`text-sm font-medium leading-tight transition-colors duration-300 ${nameColor}`}
            title={fileName}
          >
            {displayName}
          </span>
          <span className={`text-[11px] font-medium transition-colors duration-300 ${metaColor}`}>
            {downloading && progressText ? progressText : (
              <>
                {fileSize ? formatFileSize(fileSize) : ''}
                {fileSize && mimeType ? ' · ' : ''}
                {mimeType ? label : ''}
              </>
            )}
          </span>
        </div>

        {/* ---- Yuklab olish tugmasi ---- */}
        <button
          onClick={handleDownload}
          disabled={downloading}
          title={canDownload ? "Yuklab olish" : "Yuklab olish taqiqlangan"}
          className={[
            'shrink-0 w-9 h-9 rounded-full flex items-center justify-center',
            'transition-all duration-150 active:scale-90',
            btnBg,
            downloading ? 'opacity-60 cursor-wait' : '',
          ].join(' ')}
        >
          {downloading ? (
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
              <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : downloaded ? (
            <CheckCircle2 size={16} className="text-green-500 dark:text-green-400" />
          ) : canDownload ? (
            <Download size={15} />
          ) : (
            <Lock size={14} />
          )}
        </button>
      </div>
    </div>
  );
};

// ==========================================
// WRAPPER (BaseBubble bilan)
// ==========================================
const FileBubble = (props) => {
  const currentUser = useSelector((s) => s.auth.user);
  const { message, groupSettings } = props;
  const isMe = message?.user_id === currentUser?.id;
  const canDownload = groupSettings?.allow_download_media !== false;

  return (
    <BaseBubble {...props}>
      <FilePlayer
        url={message.file_url}
        fileName={message.file_name}
        fileSize={message.file_size}
        mimeType={message.mime_type}
        isMe={isMe}
        canDownload={canDownload}
      />
    </BaseBubble>
  );
};

export default FileBubble;
