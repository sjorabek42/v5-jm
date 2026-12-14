import React, { useState, useMemo, memo,useCallback } from 'react';
import BaseBubble from './BaseBubble';
import LinkPreview from './LinkPreview';
import { triggerHaptic } from '../../../utils/notificationManager';

const TRUNCATE_LENGTH = 700;

/**
 * Kod bloklari uchun nusxalash tugmasi bilan maxsus komponent
 */
const CodeBlock = memo(({ code, language, isOwn }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback((e) => {
    e.stopPropagation();
    e.preventDefault();
    navigator.clipboard.writeText(code);
    setCopied(true);
    triggerHaptic('light');
    setTimeout(() => setCopied(false), 2000);
  }, [code]);

  return (
    <div className="my-2 rounded-lg overflow-hidden border border-black/10 dark:border-white/10 bg-[#1e1e1e] text-gray-100 text-[13px] font-mono select-text w-full min-w-0">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#2d2d2d] text-gray-400 text-xs border-b border-white/5 select-none shrink-0">
        <span className="lowercase font-semibold text-gray-300 truncate mr-2">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="hover:text-white transition-colors flex items-center gap-1 text-[11px] font-sans font-medium shrink-0 ml-auto"
        >
          {copied ? '✓ Nusxalandi' : 'Nusxalash'}
        </button>
      </div>
      {/* min-w-0 va w-full overflow-x-auto bilan birga ichki scrollni kafolatlaydi */}
      <pre className="p-3 overflow-x-auto whitespace-pre font-mono leading-relaxed w-full min-w-0 block">
        <code className="block">{code}</code>
      </pre>
    </div>
  );
});

/**
 * Ichki matn elementlarini parse qilish
 */
const RenderInlineText = memo(({ text, onMentionClick, onHashtagClick, isOwn }) => {
  if (!text) return null;

  const inlineRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|@[a-zA-Z0-9_]{3,32}|https?:\/\/(?:t\.me|telegram\.me)\/[a-zA-Z0-9_]{3,32}|https?:\/\/[^\s]+|#[a-zA-Z0-9_\u0400-\u04FF]+)/g;

  const parts = text.split(inlineRegex);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;

        // 1. Inline Code (Uzun qatorlar o'ralishi uchun break-all va whitespace-pre-wrap)
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={index}
              className={`px-1.5 py-0.5 rounded text-[13px] font-mono break-all whitespace-pre-wrap inline max-w-full ${
                isOwn
                  ? 'bg-black/20 text-sky-100'
                  : 'bg-black/5 dark:bg-white/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {part.slice(1, -1)}
            </code>
          );
        }

        // 2. Bold / AI Sarlavha
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={index} className="font-bold break-words">
              {part.slice(2, -2)}
            </strong>
          );
        }

        // 3. Italic
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={index} className="italic break-words">
              {part.slice(1, -1)}
            </em>
          );
        }

        // 4. Mentions
        if (part.startsWith('@')) {
          const username = part.slice(1);
          return (
            <span
              key={index}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                triggerHaptic('light');
                onMentionClick?.(username, e);
              }}
              className={`font-semibold cursor-pointer hover:underline break-all ${
                isOwn ? 'text-sky-200' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 5. Telegram havolalari
        if (part.match(/^https?:\/\/(t\.me|telegram\.me)\//i)) {
          const username = part.split('/').filter(Boolean).pop();
          return (
            <span
              key={index}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                triggerHaptic('light');
                onMentionClick?.(username, e);
              }}
              className={`font-semibold cursor-pointer hover:underline break-all ${
                isOwn ? 'text-sky-200' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 6. Tashqi havolalar
        if (part.match(/^https?:\/\//i)) {
          return (
            <a
              key={index}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`underline font-medium hover:opacity-80 break-all ${
                isOwn ? 'text-sky-100' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {part}
            </a>
          );
        }

        // 7. Heshteglar
        if (part.startsWith('#')) {
          return (
            <span
              key={index}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                triggerHaptic('light');
                onHashtagClick?.(part, e);
              }}
              className={`font-medium cursor-pointer hover:underline break-all ${
                isOwn ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {part}
            </span>
          );
        }

        // 8. Oddiy matn
        return part;
      })}
    </>
  );
});

/**
 * Ko'p qatorli Bloklar va Parser
 */
export const FormattedRichText = memo(({ text, onMentionClick, onHashtagClick, isOwn }) => {
  if (!text) return null;

  const codeBlockRegex = /(```[\s\S]*?```)/g;
  const blocks = text.split(codeBlockRegex);

  return (
    <div className="w-full min-w-0 max-w-full overflow-hidden">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const content = block.slice(3, -3);
          const firstLineEnd = content.indexOf('\n');
          let language = '';
          let code = content;

          if (firstLineEnd !== -1) {
            const possibleLang = content.slice(0, firstLineEnd).trim();
            if (possibleLang && !possibleLang.includes(' ')) {
              language = possibleLang;
              code = content.slice(firstLineEnd + 1);
            }
          }

          return <CodeBlock key={bIdx} code={code.trim()} language={language} isOwn={isOwn} />;
        }

        const lines = block.split('\n');
        return (
          <React.Fragment key={bIdx}>
            {lines.map((line, lIdx) => {
              const isQuote = line.startsWith('>') || line.startsWith('&gt;');
              const cleanLine = isQuote ? line.replace(/^(&gt;|>)\s?/, '') : line;

              if (isQuote) {
                return (
                  <blockquote
                    key={lIdx}
                    className={`my-1 pl-3 py-1 border-l-3 rounded-r bg-black/5 dark:bg-white/5 w-full min-w-0 overflow-hidden break-words ${
                      isOwn ? 'border-sky-200' : 'border-[var(--accent)] dark:border-[var(--accent-light)]'
                    }`}
                  >
                    <RenderInlineText
                      text={cleanLine}
                      onMentionClick={onMentionClick}
                      onHashtagClick={onHashtagClick}
                      isOwn={isOwn}
                    />
                  </blockquote>
                );
              }

              return (
                <React.Fragment key={lIdx}>
                  <RenderInlineText
                    text={cleanLine}
                    onMentionClick={onMentionClick}
                    onHashtagClick={onHashtagClick}
                    isOwn={isOwn}
                  />
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
});

const TextBubble = (props) => {
  const { message, onMentionClick, onHashtagClick, isOwn } = props;
  const isLink = message?.message_type === 'link';
  const [expanded, setExpanded] = useState(false);

  const isLong = (message?.content?.length || 0) > TRUNCATE_LENGTH;

  const displayText = useMemo(() => {
    if (!message?.content) return '';
    if (!isLong || expanded) return message.content;
    return message.content.slice(0, TRUNCATE_LENGTH);
  }, [message?.content, isLong, expanded]);

  return (
    <div
      style={{
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent'
      }}
      className="select-none min-w-0"
    >
      <BaseBubble {...props}>
        <div className="px-3.5 py-2.5 min-w-0">
          {message?.content && (
            <p className={`text-[15px] leading-[1.4] whitespace-pre-wrap [word-break:normal] [overflow-wrap:break-word] text-neutral-900 ${isOwn?'text-white':'dark:text-white'} font-normal transition-colors duration-300`}>
              <FormattedRichText
                text={displayText}
                onMentionClick={onMentionClick}
                onHashtagClick={onHashtagClick}
                isOwn={isOwn}
              />
              {isLong && !expanded && (
                <>
                  {'… '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setExpanded(true);
                    }}
                    className={`font-bold cursor-pointer hover:underline ${
                      isOwn
                        ? 'text-white/90'
                        : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
                    }`}
                  >
                    Ko'proq
                  </button>
                </>
              )}
            </p>
          )}

          {isLink && message?.link_metadata && (
            <div className="mt-2">
              <LinkPreview metadata={message.link_metadata} />
            </div>
          )}
        </div>
      </BaseBubble>
    </div>
  );
};

export default memo(TextBubble);

