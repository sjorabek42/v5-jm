import React, { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import BaseBubble from './BaseBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';

const ImageBubble = (props) => {
  const { message, groupSettings } = props;
  const [showViewer, setShowViewer] = useState(false);
  const [imgError, setImgError] = useState(false);

  const canDownload = groupSettings?.allow_download_media !== false;

  return (
    <>
      <BaseBubble {...props}>
        <div
          className="relative flex flex-col cursor-pointer group rounded-xl overflow-hidden select-none"
          onClick={() => setShowViewer(true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="relative flex items-center justify-center bg-neutral-200 dark:bg-black/10 min-h-[150px] max-h-[300px] transition-colors duration-300">
            {imgError ? (
              <div className="w-[240px] h-[180px] flex items-center justify-center text-neutral-400 dark:text-white/30 text-[12px]">Rasm yuklanmadi</div>
            ) : (
              <img
                src={message.file_url}
                alt="Chat image"
                className="max-w-[280px] sm:max-w-[320px] w-auto h-auto object-cover pointer-events-none"
                loading="lazy"
                draggable="false"
                onError={() => setImgError(true)}
              />
            )}
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Maximize2 className="text-white" size={32} />
            </div>
          </div>

          {message.content && (
            <div className="px-3 py-2 text-[15px] text-neutral-900 dark:text-white/90 break-words bg-neutral-100 dark:bg-[#1c1c1e] transition-colors duration-300">
              {message.content}
            </div>
          )}
        </div>
      </BaseBubble>

      <MediaViewerModal
        isOpen={showViewer}
        onClose={() => setShowViewer(false)}
        type="image"
        url={message.file_url}
        fileName={message.file_name || 'image.jpg'}
        mimeType={message.mime_type}
        canDownload={canDownload}
        caption={message.content}
      />
    </>
  );
};

export default ImageBubble;
