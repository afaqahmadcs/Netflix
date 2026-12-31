import { useEffect, useRef } from 'react';
import { Trash2, X } from 'lucide-react';
import { Button } from '../common';
import AiMessageList from './AiMessageList';
import AiSuggestionChips from './AiSuggestionChips';
import AiChatComposer from './AiChatComposer';
import { cn } from '../../utils/formatters';

function NetflixHeaderMark() {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 shadow-[0_4px_14px_rgba(0,0,0,0.28)]">
      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 13V3H5.6L10.4 9.7V3H12.5V13H10.4L5.6 6.3V13H3.5Z" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

export default function AiChatPanel({
  messages = [],
  draft = '',
  onDraftChange,
  onSendMessage,
  onSelectSuggestion,
  onRequestClear,
  onConfirmClear,
  onCancelClear,
  confirmClearOpen = false,
  onClose,
  onRetry,
  loading = false,
  error = null,
  disabled = false,
  statusNotice = '',
  bodyOverride = null,
  className,
}) {
  const composerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const hasMessages = Array.isArray(messages) && messages.length > 0;

  // Move focus cleanly on desktop without triggering jarring mobile keyboard jump on frame 1
  useEffect(() => {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    const rafId = window.requestAnimationFrame(() => {
      if (isDesktop && !bodyOverride && !disabled) {
        composerRef.current?.focus({ preventScroll: true });
      } else {
        closeBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [bodyOverride, disabled]);

  // Escape closes inline confirmation first, then the panel
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (confirmClearOpen) {
        onCancelClear?.();
      } else {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmClearOpen, onCancelClear, onClose]);

  // Lock background page scroll on mobile full-screen sheet only
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const applyLock = () => {
      if (mq.matches) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    };
    applyLock();
    mq.addEventListener?.('change', applyLock);
    return () => {
      mq.removeEventListener?.('change', applyLock);
      document.body.style.overflow = '';
    };
  }, []);

  const handleSuggestion = (text) => {
    onSelectSuggestion?.(text);
    composerRef.current?.focus();
  };

  const handleNavigate = () => {
    // On mobile full-screen sheet, close chat so navigated destination is visible immediately
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onClose?.();
    }
  };

  return (
    <section
      id="netflix-ai-panel"
      role="dialog"
      aria-label="NETFLIX AI Discovery Companion"
      aria-modal="false"
      className={cn(
        // Mobile: full-screen 100dvh sheet, above header & MobileBottomNav (z-[60])
        'fixed inset-0 z-[60] flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0f0f11] text-white print:hidden',
        // Desktop: floating 400x610 bottom-right panel, crisp Netflix obsidian + crimson header
        'md:inset-auto md:bottom-[76px] md:right-6 md:h-[610px] md:w-[400px] md:max-h-[calc(100vh-100px)] md:max-w-[calc(100vw-48px)] md:rounded-[22px] md:border md:border-white/12 md:bg-[#0f0f11] md:shadow-[0_28px_72px_rgba(0,0,0,0.88)] md:nf-modal-enter',
        className
      )}
    >
      {/* Signature Netflix Crimson Gradient Header */}
      <header className="shrink-0 bg-gradient-to-r from-[#b80710] via-[#E50914] to-[#8a060c] pt-[env(safe-area-inset-top)] shadow-[0_6px_24px_rgba(0,0,0,0.38)]">
        <div className="flex h-[70px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <NetflixHeaderMark />
            <div className="min-w-0">
              <h1 className="truncate text-[16px] font-extrabold leading-tight tracking-tight text-white">
                NETFLIX AI
              </h1>
              <p className="truncate text-[12px] font-medium text-white/80">
                Cinema Guide &amp; Discovery
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!bodyOverride && (
              <button
                type="button"
                disabled={!hasMessages && !draft}
                onClick={onRequestClear}
                aria-label="Clear conversation"
                title="Clear conversation"
                className={cn(
                  'inline-flex h-10 w-10 items-center justify-center rounded-xl text-white/90 transition-colors duration-150 hover:bg-white/15 hover:text-white md:h-9 md:w-9',
                  'focus:outline-none focus:ring-2 focus:ring-white/60',
                  'disabled:cursor-not-allowed disabled:opacity-40'
                )}
              >
                <Trash2 size={17} aria-hidden="true" />
              </button>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close NETFLIX AI"
              title="Close (Esc)"
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-xl text-white/90 transition-colors duration-150 hover:bg-white/15 hover:text-white md:h-9 md:w-9',
                'focus:outline-none focus:ring-2 focus:ring-white/60'
              )}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Inline Clear Confirmation */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-label="Confirm clear conversation"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1a1a1f] px-4 py-2.5"
        >
          <p className="text-[12.5px] font-medium text-white">
            Clear this conversation?
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onCancelClear}
              className="min-h-[34px] rounded-lg"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={onConfirmClear}
              className="min-h-[34px] rounded-lg"
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {bodyOverride ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 pb-[max(24px,env(safe-area-inset-bottom))]">
          {bodyOverride}
        </div>
      ) : (
        <>
          <AiMessageList
            messages={messages}
            loading={loading}
            error={error}
            statusNotice={statusNotice}
            onRetry={onRetry}
            onSelectSuggestion={handleSuggestion}
            onNavigate={handleNavigate}
            disabled={disabled || loading}
          />

          {hasMessages && (
            <div className="shrink-0 border-t border-white/[0.06] bg-[#141417] pt-2">
              <AiSuggestionChips
                onSelectSuggestion={handleSuggestion}
                onNavigate={handleNavigate}
                disabled={disabled || loading}
                layout="scroll"
                className="px-4"
              />
            </div>
          )}

          <AiChatComposer
            ref={composerRef}
            value={draft}
            onChange={onDraftChange}
            onSubmit={onSendMessage}
            disabled={disabled}
            loading={loading}
            className="pb-[max(10px,env(safe-area-inset-bottom))]"
          />
        </>
      )}
    </section>
  );
}
