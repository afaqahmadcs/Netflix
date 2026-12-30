import { useEffect, useRef } from 'react';
import { AlertCircle, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '../common';
import AiMessageBubble from './AiMessageBubble';
import AiSuggestionChips from './AiSuggestionChips';
import { cn } from '../../utils/formatters';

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
    el.scrollIntoView({ behavior: safeMessages.length > 1 ? 'smooth' : 'auto', block: 'end' });
  }, [isEmpty, safeMessages.length, loading, error]);

  return (
    <div
      ref={scrollContainerRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Conversation messages"
      className={cn(
        'flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 sm:px-4 md:py-2.5',
        className
      )}
    >
      {statusNotice && (
        <div className="mb-3 rounded-lg border border-white/10 bg-surface-secondary px-3 py-2 text-[12px] leading-snug text-on-surface-secondary">
          {statusNotice}
        </div>
      )}

      {isEmpty ? (
        <div className="flex flex-col justify-start gap-3.5 py-1 md:gap-2.5 md:py-0.5">
          <div className="space-y-1.5 md:space-y-1">
            <div className="flex flex-col items-center gap-2 text-center md:flex-row md:items-center md:gap-2.5 md:text-left">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary md:h-8 md:w-8">
                <Sparkles size={17} aria-hidden="true" />
              </div>
              <h2 className="text-[16px] font-bold tracking-tight text-white md:text-[15px]">
                Ask NETFLIX AI
              </h2>
            </div>
            <p className="mx-auto max-w-[320px] text-center text-[13px] leading-[1.45] text-on-surface-secondary md:mx-0 md:max-w-none md:text-left md:text-[12.5px] md:leading-[1.4]">
              Read-only help for catalog titles, cinemas, upcoming showtimes, and booking steps.
              Private tickets stay in My Bookings.
            </p>
          </div>

          <AiSuggestionChips
            onSelectSuggestion={onSelectSuggestion}
            onNavigate={onNavigate}
            disabled={disabled}
            layout="wrap"
            className="justify-center md:justify-start md:gap-1.5"
          />
        </div>
      ) : (
        <div className="space-y-3">
          {safeMessages.map((msg, idx) => (
            <AiMessageBubble
              key={msg.id || `${msg.role}-${idx}`}
              message={msg}
              onNavigate={onNavigate}
            />
          ))}

          {loading && (
            <div
              role="status"
              aria-label="Loading response"
              className="w-full max-w-[92%] space-y-2.5 rounded-xl rounded-bl-sm border border-white/[0.08] bg-surface-secondary px-3.5 py-3"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-surface-card px-2.5 py-1">
                <span className="h-2 w-2 animate-pulse rounded-full bg-primary" aria-hidden="true" />
                <span className="text-[12px] font-medium text-on-surface-secondary">
                  Checking live catalog &amp; showtimes...
                </span>
              </div>
              <div className="space-y-1.5" aria-hidden="true">
                <div className="nf-shimmer h-2.5 w-3/4 rounded-full" />
                <div className="nf-shimmer h-2.5 w-1/2 rounded-full" />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-col gap-2.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-3 text-[12.5px] leading-snug text-white"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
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
                    className="min-h-[36px] border-white/20 text-white hover:bg-white/10"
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
