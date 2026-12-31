import { useEffect, useRef } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '../common';
import AiMessageBubble from './AiMessageBubble';
import AiSuggestionChips from './AiSuggestionChips';
import { cn } from '../../utils/formatters';

function NetflixBotAvatar() {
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

export default function AiMessageList({
  messages = [],
  loading = false,
  error = null,
  statusNotice = '',
  onRetry,
  onSelectSuggestion,
  onNavigate,
  disabled = false,
  className,
}) {
  const scrollContainerRef = useRef(null);
  const endRef = useRef(null);

  const safeMessages = Array.isArray(messages) ? messages : [];
  const isEmpty = safeMessages.length === 0 && !loading && !error;

  useEffect(() => {
    if (isEmpty) {
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
      return;
    }
    const el = endRef.current;
    if (!el || typeof el.scrollIntoView !== 'function') return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    el.scrollIntoView({
      behavior: !isMobile && safeMessages.length > 1 ? 'smooth' : 'auto',
      block: 'end',
    });
  }, [isEmpty, safeMessages.length, loading, error]);

  return (
    <div
      ref={scrollContainerRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Conversation messages"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#0f0f11] px-4 py-4',
        className
      )}
    >
      {statusNotice && (
        <div className="mb-3 rounded-xl border border-white/10 bg-[#1a1a1f] px-3 py-2 text-[12px] leading-snug text-[#c8c8d0]">
          {statusNotice}
        </div>
      )}

      {isEmpty ? (
        <div className="space-y-4">
          {/* Reference-style Welcome Card (Netflix dark cinema luxury) */}
          <div className="flex items-start gap-2.5">
            <NetflixBotAvatar />
            <div className="min-w-0 flex-1 space-y-3 rounded-[18px] rounded-tl-[6px] border border-white/[0.08] bg-[#1a1a1f] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
              <p className="text-[14.5px] leading-snug text-white">
                Hi! Welcome to <strong className="font-bold">NETFLIX AI</strong>.
              </p>
              <p className="text-[13px] leading-[1.5] text-[#c7c7cf]">
                I&apos;m your cinema guide &amp; discovery assistant. I can help you with:
              </p>
              <ul className="space-y-2 text-[13px] leading-[1.45] text-[#e5e5ea]">
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-white">Movies &amp; Series</strong> — discover titles, genres, and upcoming releases
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-white">Cinemas &amp; Showtimes</strong> — check venues, timings, and seat availability
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-white">Booking Help</strong> — how ticket booking works (private tickets stay in My Bookings)
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <AiSuggestionChips
            onSelectSuggestion={onSelectSuggestion}
            onNavigate={onNavigate}
            disabled={disabled}
            layout="wrap"
            className="pl-[42px]"
          />
        </div>
      ) : (
        <div className="space-y-3.5">
          {safeMessages.map((msg, idx) => (
            <AiMessageBubble
              key={msg.id || `${msg.role}-${idx}`}
              message={msg}
              onNavigate={onNavigate}
            />
          ))}

          {loading && (
            <div className="flex items-start gap-2.5">
              <NetflixBotAvatar />
              <div
                role="status"
                aria-label="Loading response"
                className="w-full max-w-[82%] space-y-2.5 rounded-[18px] rounded-tl-[6px] border border-white/[0.08] bg-[#1a1a1f] px-4 py-3.5"
              >
                <div className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#E50914]" aria-hidden="true" />
                  <span className="text-[12px] font-medium text-[#bcbcc6]">
                    Finding answer...
                  </span>
                </div>
                <div className="space-y-1.5" aria-hidden="true">
                  <div className="nf-shimmer h-2.5 w-3/4 rounded-full" />
                  <div className="nf-shimmer h-2.5 w-1/2 rounded-full" />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-col gap-2.5 rounded-2xl border border-[#E50914]/40 bg-[#E50914]/10 px-4 py-3 text-[12.5px] leading-snug text-white"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-[#E50914]" aria-hidden="true" />
                <p className="flex-1 text-white/95">
                  {typeof error === 'string'
                    ? error
                    : error.message || 'Unable to reach NETFLIX AI right now.'}
                </p>
              </div>
              {error?.retryable && onRetry && (
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                    className="min-h-[36px] rounded-lg border-white/20 text-white hover:bg-white/10"
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    Retry
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div ref={endRef} aria-hidden="true" />
    </div>
  );
}
