import { useEffect, useRef } from 'react';
import { Trash2, X } from 'lucide-react';
import { Badge, Button } from '../common';
import AiPrivacyNotice from './AiPrivacyNotice';
import AiMessageList from './AiMessageList';
import AiSuggestionChips from './AiSuggestionChips';
import AiChatComposer from './AiChatComposer';
import { cn } from '../../utils/formatters';

function NetflixHeaderMark() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
  privacyExpanded,
  onTogglePrivacy,
  statusNotice = '',
  bodyOverride = null,
  className,
}) {
  const composerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const hasMessages = Array.isArray(messages) && messages.length > 0;

  // Move focus into the dialog cleanly without trapping Tab
  useEffect(() => {
    const focusTimer = setTimeout(() => {
      if (!bodyOverride && !disabled) {
        composerRef.current?.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    }, 0);
    return () => clearTimeout(focusTimer);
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
        'fixed inset-0 z-[60] flex h-[100dvh] w-full flex-col overflow-hidden bg-surface text-on-surface print:hidden',
        // Desktop: floating 400x600 bottom-right panel, NO dim backdrop
        'md:inset-auto md:bottom-[76px] md:right-6 md:h-[600px] md:w-[400px] md:max-h-[calc(100vh-100px)] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-white/10 md:bg-[#1b1b1d]/95 md:shadow-[0_24px_64px_rgba(0,0,0,0.82)] md:backdrop-blur-xl md:nf-modal-enter',
        className
      )}
    >
      {/* Header with mobile top safe-area inset */}
      <header className="shrink-0 border-b border-white/10 bg-[#070B0C]/95 pt-[env(safe-area-inset-top)]">
        <div className="flex h-[58px] items-center justify-between gap-2 px-3.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <NetflixHeaderMark />
            <h1 className="truncate text-[15px] font-bold tracking-tight text-white">
              NETFLIX AI
            </h1>
            <Badge
              variant="muted"
              className="shrink-0 rounded-full border-white/15 bg-surface-card px-2 py-0.5 text-[11px] font-semibold text-on-surface-secondary"
            >
              Read-Only
            </Badge>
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
                  'inline-flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-secondary transition-colors duration-state-change hover:bg-white/10 hover:text-white md:h-9 md:w-9',
                  'focus:outline-none focus:ring-2 focus:ring-primary/60',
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
                'inline-flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-secondary transition-colors duration-state-change hover:bg-white/10 hover:text-white md:h-9 md:w-9',
                'focus:outline-none focus:ring-2 focus:ring-primary/60'
              )}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Google Gemini Free Tier privacy disclosure */}
      <AiPrivacyNotice
        expanded={privacyExpanded}
        onToggle={onTogglePrivacy}
        onNavigate={handleNavigate}
      />

      {/* Inline Clear Confirmation (stays layered above panel content, never behind z-[60]) */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-label="Confirm clear conversation"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline bg-surface-card px-3.5 py-2.5 sm:px-4"
        >
          <p className="text-[12.5px] font-medium text-white">
            Clear this conversation?
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onCancelClear}
              className="min-h-[36px]"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={onConfirmClear}
              className="min-h-[36px]"
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {bodyOverride ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-6 pb-[max(24px,env(safe-area-inset-bottom))]">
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
            <div className="shrink-0 border-t border-white/[0.06] bg-surface-secondary/70 pt-2">
              <AiSuggestionChips
                onSelectSuggestion={handleSuggestion}
                onNavigate={handleNavigate}
                disabled={disabled || loading}
                layout="scroll"
                className="px-3.5 sm:px-4"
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
