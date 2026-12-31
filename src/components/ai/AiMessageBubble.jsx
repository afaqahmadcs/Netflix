import { Link } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  ChevronRight,
  Film,
  Sparkles,
} from 'lucide-react';
import { isSafeInternalHref } from '../../utils/aiChat';
import {
  detectTextDirection,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from '../../utils/aiMarkdown';
import { cn } from '../../utils/formatters';

function renderInlineTokens(tokens, keyPrefix = 'in') {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.type === 'bold') {
      return (
        <strong key={key} className="font-semibold text-white">
          {renderInlineTokens(token.children || [], key)}
        </strong>
      );
    }
    if (token.type === 'italic') {
      return (
        <em key={key} className="italic text-white/95">
          {renderInlineTokens(token.children || [], key)}
        </em>
      );
    }
    if (token.type === 'code') {
      return (
        <code
          key={key}
          dir="ltr"
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-white [unicode-bidi:isolate]"
        >
          {token.value}
        </code>
      );
    }
    return token.value;
  });
}

function formatBubbleTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function AiAvatarBadge() {
  return (
    <div
      aria-hidden="true"
      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#E50914] to-[#9b060e] shadow-[0_4px_12px_rgba(229,9,20,0.35)] ring-1 ring-white/15"
    >
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <path d="M3.5 13V3H5.6L10.4 9.7V3H12.5V13H10.4L5.6 6.3V13H3.5Z" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

function SafeMarkdownContent({ text }) {
  const blocks = parseMarkdownBlocks(text);
  if (blocks.length === 0) return null;
  const messageDir = detectTextDirection(text);

  return (
    <div className="space-y-2 break-words text-[13.5px] leading-[1.55] text-white/95">
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        if (block.type === 'heading') {
          const Tag = block.level === 2 ? 'h3' : 'h4';
          return (
            <Tag
              key={key}
              dir="auto"
              className={cn(
                'font-bold tracking-tight text-white',
                block.level === 2 ? 'pt-0.5 text-[14.5px]' : 'text-[13.5px]'
              )}
            >
              {renderInlineTokens(parseInlineMarkdown(block.text), key)}
            </Tag>
          );
        }

        if (block.type === 'ul' || block.type === 'ol') {
          const ListTag = block.type === 'ol' ? 'ol' : 'ul';
          const listSample = block.items
            .map((it) => [it.text, ...(it.subItems || []).map((s) => s.text)].join(' '))
            .join(' ');
          const listDir =
            detectTextDirection(listSample) === 'rtl' || messageDir === 'rtl'
              ? 'rtl'
              : 'auto';
          return (
            <ListTag
              key={key}
              dir={listDir}
              className={cn(
                'space-y-1.5 ps-4 marker:text-[#E50914]',
                block.type === 'ol' ? 'list-decimal' : 'list-disc'
              )}
            >
              {block.items.map((item, itemIdx) => {
                const itemKey = `${key}-i-${itemIdx}`;
                return (
                  <li key={itemKey} dir={listDir} className="space-y-1 ps-0.5">
                    <span>{renderInlineTokens(parseInlineMarkdown(item.text), itemKey)}</span>
                    {item.subItems?.length > 0 && (
                      <ul
                        dir={listDir}
                        className="list-disc space-y-0.5 ps-4 text-[13px] text-on-surface-secondary"
                      >
                        {item.subItems.map((sub, subIdx) => (
                          <li key={`${itemKey}-s-${subIdx}`} dir={listDir}>
                            {renderInlineTokens(
                              parseInlineMarkdown(sub.text),
                              `${itemKey}-s-${subIdx}`
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ListTag>
          );
        }

        return (
          <p key={key} dir="auto">
            {block.lines.map((line, lineIdx) => (
              <span key={`${key}-l-${lineIdx}`}>
                {lineIdx > 0 && <br />}
                {renderInlineTokens(parseInlineMarkdown(line), `${key}-l-${lineIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

const CARD_META = {
  movie: { label: 'Title', icon: Film },
  cinema: { label: 'Cinema', icon: Building2 },
  showtime: { label: 'Showtime', icon: CalendarClock },
  event: { label: 'Event', icon: Sparkles },
};

function ResultCard({ card, onNavigate }) {
  const typeKey = typeof card?.type === 'string' ? card.type.trim().toLowerCase() : '';
  const config = CARD_META[typeKey];
  if (!config) return null; // Never render 'booking' or unknown card types

  const title = typeof card?.title === 'string' ? card.title.trim() : '';
  const href = typeof card?.href === 'string' ? card.href.trim() : '';
  if (!title || !isSafeInternalHref(href)) return null;

  const subtitle = typeof card?.subtitle === 'string' ? card.subtitle.trim() : '';
  const meta = typeof card?.meta === 'string' ? card.meta.trim() : '';
  const Icon = config.icon;

  return (
    <Link
      to={href}
      onClick={onNavigate}
      className="group flex min-h-[48px] items-center justify-between gap-3 rounded-lg border border-outline bg-surface-card px-3 py-2.5 transition-colors duration-state-change hover:border-white/25 hover:bg-surface-elevated focus:outline-none focus:ring-2 focus:ring-primary/60"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <Icon size={13} className="shrink-0 text-primary" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {config.label}
          </span>
        </div>
        <p className="truncate text-[13.5px] font-semibold text-white">{title}</p>
        {subtitle && (
          <p className="truncate text-[12px] text-on-surface-secondary">{subtitle}</p>
        )}
        {meta && (
          <span className="inline-block rounded-full border border-white/10 bg-surface-secondary px-2 py-0.5 text-[11px] font-semibold text-on-surface-secondary tabular-nums">
            {meta}
          </span>
        )}
      </div>
      <ChevronRight
        size={16}
        className="shrink-0 text-muted transition-transform duration-state-change group-hover:translate-x-0.5 group-hover:text-white"
        aria-hidden="true"
      />
    </Link>
  );
}

export default function AiMessageBubble({ message, onNavigate }) {
  if (!message || typeof message !== 'object') return null;

  const role = String(message.role || '').toLowerCase();
  const isUser = role === 'user';
  const content = typeof message.content === 'string' ? message.content : '';
  const notice = typeof message.notice === 'string' ? message.notice.trim() : '';
  const rawCards = Array.isArray(message.cards) ? message.cards : [];

  const safeCards = !isUser
    ? rawCards.filter((card) => {
        const typeKey = typeof card?.type === 'string' ? card.type.trim().toLowerCase() : '';
        return Boolean(
          CARD_META[typeKey] &&
            typeof card?.title === 'string' &&
            card.title.trim() &&
            isSafeInternalHref(card?.href)
        );
      })
    : [];

  const timestamp = formatBubbleTime(message.createdAt);

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-[18px] rounded-tr-[6px] bg-gradient-to-br from-[#E50914] to-[#b20710] px-4 py-2.5 text-[14px] leading-[1.45] text-white shadow-[0_6px_18px_rgba(229,9,20,0.28)]">
          <p className="whitespace-pre-wrap break-words font-medium">{content}</p>
          {timestamp && (
            <p className="mt-1 text-right text-[10.5px] font-medium tabular-nums text-white/75">
              {timestamp}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-start gap-2.5">
      <AiAvatarBadge />
      <div
        className={cn(
          'min-w-0 flex-1 max-w-[88%] space-y-2.5 rounded-[18px] rounded-tl-[6px] border border-white/[0.08] bg-[#1a1a1f] px-4 py-3.5 text-[13.5px] leading-[1.55] text-[#f3f3f5] shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
        )}
      >
        {content && <SafeMarkdownContent text={content} />}

        {safeCards.length > 0 && (
          <div className="space-y-2 pt-0.5" role="list" aria-label="Matching results">
            {safeCards.map((card, index) => (
              <div key={`${card.type}-${card.href}-${index}`} role="listitem">
                <ResultCard card={card} onNavigate={onNavigate} />
              </div>
            ))}
          </div>
        )}

        {(notice || timestamp) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2 text-[11px] leading-snug text-[#8e8e98]">
            <span>{notice}</span>
            {timestamp && <span className="shrink-0 tabular-nums">{timestamp}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
