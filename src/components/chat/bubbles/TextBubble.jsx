import React, { useState, useMemo, memo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import BaseBubble from './BaseBubble';
import LinkPreview from './LinkPreview';
import { selectUser } from '../../../redux/authSlice';
import { triggerHaptic } from '../../../utils/notificationManager';

const TRUNCATE_LENGTH = 700;
const RICH_MARKUP_REGEX = /```|`|\*|__|~~|\|\||\[[^\]]+\]\(https?:\/\/|(^|\n)(&gt;|>)|#|(^|\s)_[^_\s][^_]*_(\s|$)/m;

const SpoilerSpan = memo(({ text, isOwn }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        triggerHaptic('light');
        setRevealed((r) => !r);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((r) => !r);
        }
      }}
      className={`inline-block px-1 rounded-md transition-all duration-200 cursor-pointer select-none ${
        revealed
          ? isOwn
            ? 'bg-white/15'
            : 'bg-black/6 dark:bg-white/10'
          : isOwn
            ? 'bg-white/30 text-transparent blur-[4px]'
            : 'bg-neutral-400/45 dark:bg-white/25 text-transparent blur-[4px]'
      }`}
      title={revealed ? undefined : "Ko'rish uchun bosing"}
    >
      {text}
    </span>
  );
});
SpoilerSpan.displayName = 'SpoilerSpan';

/**
 * Kod bloklari uchun nusxalash tugmasi bilan kristall qorong'i komponent
 */
const CodeBlock = memo(({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(
    (e) => {
      e.stopPropagation();
      e.preventDefault();
      navigator.clipboard?.writeText(code);
      setCopied(true);
      triggerHaptic('light');
      setTimeout(() => setCopied(false), 2000);
    },
    [code]
  );

  return (
    <div className="my-2 rounded-[14px] overflow-hidden border border-white/15 bg-[#141720]/95 text-gray-100 text-[12.5px] sm:text-[13px] font-mono select-text w-full min-w-0 max-w-[min(76vw,440px)] sm:max-w-[460px] grid grid-cols-1 shadow-md">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white/8 text-gray-300 text-xs border-b border-white/10 select-none min-w-0">
        <span className="lowercase font-semibold text-gray-200 truncate">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors text-[11px] font-sans font-medium shrink-0 cursor-pointer border-0"
        >
          {copied ? '✓ Nusxalandi' : 'Nusxalash'}
        </button>
      </div>
      <pre className="p-3 w-0 min-w-full overflow-x-auto whitespace-pre font-mono leading-relaxed block custom-scrollbar">
        <code className="block w-max min-w-full">{code}</code>
      </pre>
    </div>
  );
});

CodeBlock.displayName = 'CodeBlock';

/**
 * Ichki matn elementlarini parse qilish
 * Oddiy so'zlar, @mention va #hashtag lar hech qachon yarmidan bo'linmaydi
 */
const RenderInlineText = memo(({ text, onMentionClick, onHashtagClick, isOwn }) => {
  if (!text) return null;

  const inlineRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\|\|[^|]+\|\||\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|@[a-zA-Z0-9_]{3,32}|https?:\/\/(?:t\.me|telegram\.me)\/[a-zA-Z0-9_]{3,32}|https?:\/\/[^\s<]+|#[a-zA-Z0-9_\u0400-\u04FF]+)/g;

  const parts = text.split(inlineRegex);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;

        // 1. Inline Code
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={index}
              className={`px-1.5 py-0.5 rounded-md text-[0.9em] font-mono whitespace-pre-wrap [overflow-wrap:break-word] ${
                isOwn
                  ? 'bg-black/25 text-sky-100'
                  : 'bg-black/7 dark:bg-white/12 text-rose-600 dark:text-rose-300'
              }`}
            >
              {part.slice(1, -1)}
            </code>
          );
        }

        // 2. Bold (**text** or __text__)
        if (
          ((part.startsWith('**') && part.endsWith('**')) ||
            (part.startsWith('__') && part.endsWith('__'))) &&
          part.length > 4
        ) {
          return (
            <strong key={index} className="font-bold">
              {part.slice(2, -2)}
            </strong>
          );
        }

        // 3. Strikethrough (~~text~~)
        if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
          return (
            <del key={index} className="line-through opacity-80">
              {part.slice(2, -2)}
            </del>
          );
        }

        // 4. Spoiler (||text||)
        if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
          return <SpoilerSpan key={index} text={part.slice(2, -2)} isOwn={isOwn} />;
        }

        // 5. Italic (*text*)
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={index} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }

        // 6. Markdown link [label](https://...)
        if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
          const match = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
          if (match) {
            return (
              <a
                key={index}
                href={match[2]}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`lg-msg-link underline font-medium hover:opacity-80 ${
                  isOwn ? 'text-sky-100' : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {match[1]}
              </a>
            );
          }
        }

        // 4. Mentions (@username)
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
              className={`font-semibold cursor-pointer hover:underline ${
                isOwn ? 'text-sky-100 font-bold' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 5. Telegram havolalari
        if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(part)) {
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
              className={`lg-msg-link font-semibold cursor-pointer hover:underline ${
                isOwn ? 'text-sky-100' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 6. Tashqi havolalar (faqat URL kerak bo'lganda bo'linadi)
        if (/^https?:\/\//i.test(part)) {
          return (
            <a
              key={index}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`lg-msg-link underline font-medium hover:opacity-80 ${
                isOwn ? 'text-sky-100' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {part}
            </a>
          );
        }

        // 7. Heshteglar (#hashtag)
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
              className={`font-medium cursor-pointer hover:underline ${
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

RenderInlineText.displayName = 'RenderInlineText';

/**
 * Ko'p qatorli bloklar va iqtiboslar parseri
 */
export const FormattedRichText = memo(({ text, onMentionClick, onHashtagClick, isOwn, inline = false }) => {
  if (!text) return null;

  const codeBlockRegex = /(```[\s\S]*?```)/g;
  const blocks = text.split(codeBlockRegex);
  const Wrapper = inline ? 'span' : 'div';

  return (
    <Wrapper className={inline ? 'inline min-w-0 max-w-full [overflow-wrap:anywhere]' : 'w-full min-w-0 max-w-full'}>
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

          return <CodeBlock key={bIdx} code={code.trim()} language={language} />;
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
                    className={`my-1.5 pl-3 pr-2 py-1 border-l-[3px] rounded-r-lg w-full min-w-0 max-w-full ${
                      isOwn
                        ? 'bg-black/15 border-sky-200'
                        : 'bg-black/5 dark:bg-white/8 border-[var(--accent)] dark:border-[var(--accent-light)]'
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
    </Wrapper>
  );
});

FormattedRichText.displayName = 'FormattedRichText';

const TextBubble = (props) => {
  const { message, onMentionClick, onHashtagClick } = props;
  const currentUser = useSelector(selectUser);
  const isOwn = props.isOwn ?? (message?.user_id === currentUser?.id);
  const content = message?.content || '';
  const isLink = message?.message_type === 'link';
  const hasLinkPreview = isLink && Boolean(message?.link_metadata);
  const [expanded, setExpanded] = useState(false);

  const isLong = content.length > TRUNCATE_LENGTH;

  // Oddiy qisqa xabar ("Salom", "@user", "https://...") -> BaseBubble'ning inline vaqt rejimi
  const usePlainInline = useMemo(() => {
    if (!content || isLong || hasLinkPreview) return false;
    return !RICH_MARKUP_REGEX.test(content);
  }, [content, isLong, hasLinkPreview]);

  const displayText = useMemo(() => {
    if (!content) return '';
    if (!isLong || expanded) return content;
    return content.slice(0, TRUNCATE_LENGTH);
  }, [content, isLong, expanded]);

  if (usePlainInline) {
    return <BaseBubble {...props}>{content}</BaseBubble>;
  }

  return (
    <BaseBubble {...props}>
      <div className="w-full min-w-0 max-w-full">
        {content && (
          <div
            className={`lg-msg-text text-[length:var(--msg-font-size)] leading-[var(--msg-line-height)] font-normal ${
              isOwn ? 'text-white' : 'text-neutral-900 dark:text-white'
            }`}
          >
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
                  className={`font-bold cursor-pointer hover:underline bg-transparent border-0 p-0 inline ${
                    isOwn
                      ? 'text-white/95'
                      : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
                  }`}
                >
                  Ko'proq
                </button>
              </>
            )}
          </div>
        )}

        {hasLinkPreview && (
          <div className="mt-2 w-full min-w-0 max-w-full">
            <LinkPreview metadata={message.link_metadata} />
          </div>
        )}
      </div>
    </BaseBubble>
  );
};

export default memo(TextBubble);