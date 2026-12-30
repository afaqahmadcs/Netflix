import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Lock, Ticket } from 'lucide-react';
import { LoadingSpinner } from '../common';
import { useEngagement } from '../../context/EngagementContext';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { ROUTES } from '../../routes/routePaths';
import { sendAiChatMessage } from '../../services/aiChatService';
import {
  AI_MAX_MESSAGE_CHARS,
  INITIAL_PRIVACY_NOTICE_STATE,
  reducePrivacyNoticeState,
  shouldHideAiLauncher,
} from '../../utils/aiChat';
import AiChatLauncher from './AiChatLauncher';

const AiChatPanel = lazy(() => import('./AiChatPanel'));

function PanelSuspenseFallback() {
  return (
    <div
      role="status"
      aria-label="Loading NETFLIX AI"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-surface text-white md:inset-auto md:bottom-[76px] md:right-6 md:h-[600px] md:w-[400px] md:rounded-2xl md:border md:border-white/10 md:bg-[#1b1b1d]/95 md:shadow-2xl md:backdrop-blur-xl print:hidden"
    >
      <LoadingSpinner label="Opening NETFLIX AI..." />
    </div>
  );
}

/**
 * Connected root widget for NETFLIX AI inside CustomerLayout.
 * - Gated on EngagementContext (`authReady`, `isAuthenticated`, `session`).
 * - Sends requests exclusively through `sendAiChatMessage()` (zero tokens/IDs in body).
 * - Keeps all conversation state ephemeral in React memory (zero localStorage/DB).
 * - Aborts pending requests and guards against race conditions on unmount, close,
 *   route suppression, clear-chat, sign-out, or user switch.
 */
export default function AiChatWidget({ defaultOpen = false }) {
  const { pathname } = useLocation();
  const { user, session, authReady, isAuthenticated, showToast } = useEngagement();

  const hiddenByRoute = shouldHideAiLauncher(pathname);
  const activeUserId = user?.id || '';
  const hasSessionToken = Boolean(session?.access_token);

  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastFailedMessage, setLastFailedMessage] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [requiresAuthOverride, setRequiresAuthOverride] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [privacyState, setPrivacyState] = useState(() => ({
    ...INITIAL_PRIVACY_NOTICE_STATE,
  }));

  const launcherRef = useRef(null);
  const wasOpenRef = useRef(defaultOpen);
  const mountedRef = useRef(true);
  const isOpenRef = useRef(defaultOpen);
  const activeUserIdRef = useRef(activeUserId);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);

  isOpenRef.current = open;
  activeUserIdRef.current = activeUserId;

  const abortActiveRequest = useCallback(() => {
    requestSeqRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const resetConversationState = useCallback(() => {
    abortActiveRequest();
    setMessages([]);
    setDraft('');
    setLoading(false);
    setError(null);
    setLastFailedMessage('');
    setConfirmClearOpen(false);
    setCooldownUntil(0);
    setPrivacyState(reducePrivacyNoticeState(undefined, { type: 'RESET' }));
  }, [abortActiveRequest]);

  // Track mount status & abort on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortActiveRequest();
    };
  }, [abortActiveRequest]);

  // Clear messages and abort requests whenever user signs out or switches accounts
  const prevUserIdRef = useRef(activeUserId);
  useEffect(() => {
    if (prevUserIdRef.current !== activeUserId) {
      prevUserIdRef.current = activeUserId;
      resetConversationState();
      setRequiresAuthOverride(false);
    }
  }, [activeUserId, resetConversationState]);

  // Suppress panel & abort active request when navigating to a hidden route
  useEffect(() => {
    if (hiddenByRoute) {
      abortActiveRequest();
      setLoading(false);
      setConfirmClearOpen(false);
      setOpen(false);
      setMessages((prev) => prev.filter((msg) => msg.status !== 'pending'));
    }
  }, [hiddenByRoute, abortActiveRequest]);

  // Restore focus to launcher whenever panel closes on a visible route
  useEffect(() => {
    if (!hiddenByRoute && wasOpenRef.current && !open) {
      launcherRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open, hiddenByRoute]);

  // Rate-limit cooldown timer
  const cooldownRemaining =
    cooldownUntil > 0 ? Math.max(0, Math.ceil((cooldownUntil - nowTs) / 1000)) : 0;

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      if (cooldownUntil !== 0) setCooldownUntil(0);
      return undefined;
    }
    setNowTs(Date.now());
    const id = setInterval(() => {
      const current = Date.now();
      setNowTs(current);
      if (current >= cooldownUntil) {
        setCooldownUntil(0);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  const handleClose = useCallback(() => {
    abortActiveRequest();
    setLoading(false);
    setConfirmClearOpen(false);
    setMessages((prev) => prev.filter((msg) => msg.status !== 'pending'));
    setOpen(false);
  }, [abortActiveRequest]);

  const handleToggle = useCallback(() => {
    if (open) {
      handleClose();
    } else {
      setConfirmClearOpen(false);
      setOpen(true);
    }
  }, [open, handleClose]);

  const handleSelectSuggestion = useCallback((text) => {
    setDraft(typeof text === 'string' ? text.slice(0, AI_MAX_MESSAGE_CHARS) : '');
  }, []);

  const canSendNow =
    isSupabaseConfigured &&
    authReady &&
    isAuthenticated &&
    hasSessionToken &&
    !requiresAuthOverride &&
    !loading &&
    cooldownRemaining === 0;

  const dispatchMessage = useCallback(
    async (rawText, { isRetry = false } = {}) => {
      const clean = String(rawText || '').trim();
      if (!clean || clean.length > AI_MAX_MESSAGE_CHARS) return;
      if (!canSendNow) return;

      // Capture clean history snapshot before appending current pending message
      const priorHistory = isRetry
        ? messages.filter((msg, idx) => {
            const isLastFailed =
              idx === messages.length - 1 &&
              msg.role === 'user' &&
              msg.status === 'error';
            return !isLastFailed;
          })
        : messages;

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setDraft('');
      setError(null);
      setLastFailedMessage('');
      setLoading(true);
      setMessages([
        ...priorHistory,
        { id: userMsgId, role: 'user', content: clean, status: 'pending' },
      ]);

      abortActiveRequest();
      const seq = requestSeqRef.current;
      const capturedUserId = activeUserIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await sendAiChatMessage({
          message: clean,
          history: priorHistory,
          currentRoute: pathname,
          signal: controller.signal,
        });

        if (
          !mountedRef.current ||
          !isOpenRef.current ||
          requestSeqRef.current !== seq ||
          activeUserIdRef.current !== capturedUserId
        ) {
          return;
        }

        const assistantMsgId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setMessages((prev) => [
          ...prev.map((msg) =>
            msg.id === userMsgId ? { ...msg, status: 'sent' } : msg
          ),
          {
            id: assistantMsgId,
            role: 'model',
            content: result.reply,
            cards: result.cards,
            notice: result.notice,
            status: 'complete',
          },
        ]);
        setPrivacyState((prev) =>
          reducePrivacyNoticeState(prev, { type: 'MESSAGE_SENT' })
        );
      } catch (err) {
        if (
          err?.code === 'ABORTED_BY_USER' ||
          !mountedRef.current ||
          !isOpenRef.current ||
          requestSeqRef.current !== seq ||
          activeUserIdRef.current !== capturedUserId
        ) {
          return;
        }

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === userMsgId ? { ...msg, status: 'error' } : msg
          )
        );

        if (err?.requiresAuth) {
          setRequiresAuthOverride(true);
          setError(null);
          showToast?.('Your session has expired. Please sign in again to use NETFLIX AI.', {
            showSignIn: true,
            tone: 'error',
          });
          return;
        }

        if (err?.status === 429 && err?.retryAfterSec) {
          const nextUntil = Date.now() + err.retryAfterSec * 1000;
          setNowTs(Date.now());
          setCooldownUntil(nextUntil);
          setLastFailedMessage(clean);
          setError({
            code: err.code || 'RATE_LIMITED',
            status: 429,
            message: err.message,
            isRateLimit: true,
            isQuota: err.code === 'GEMINI_QUOTA_EXHAUSTED',
            retryable: true,
          });
          return;
        }

        setLastFailedMessage(err?.retryable ? clean : '');
        setError({
          code: err?.code || 'INTERNAL_ERROR',
          status: err?.status ?? null,
          message:
            err?.message || 'Unable to reach NETFLIX AI right now. Please try again.',
          retryable: Boolean(err?.retryable),
        });
      } finally {
        if (requestSeqRef.current === seq) {
          abortControllerRef.current = null;
          if (mountedRef.current) {
            setLoading(false);
          }
        }
      }
    },
    [canSendNow, messages, abortActiveRequest, pathname, showToast]
  );

  const handleSend = useCallback(() => {
    dispatchMessage(draft, { isRetry: false });
  }, [dispatchMessage, draft]);

  const handleRetry = useCallback(() => {
    if (!lastFailedMessage || !canSendNow) return;
    dispatchMessage(lastFailedMessage, { isRetry: true });
  }, [dispatchMessage, lastFailedMessage, canSendNow]);

  const handleTogglePrivacy = useCallback(() => {
    setPrivacyState((prev) => reducePrivacyNoticeState(prev, { type: 'TOGGLE' }));
  }, []);

  const handleConfirmClear = useCallback(() => {
    resetConversationState();
  }, [resetConversationState]);

  const handleLinkNavigation = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      handleClose();
    }
  }, [handleClose]);

  if (hiddenByRoute) {
    return null;
  }

  // Derive active body override for unconfigured, loading-auth, or signed-out states
  let bodyOverride = null;
  if (!isSupabaseConfigured) {
    bodyOverride = (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-outline bg-surface-card text-vip-gold">
          <AlertTriangle size={20} aria-hidden="true" />
        </div>
        <h2 className="text-[16px] font-bold text-white">AI Assistant Unavailable</h2>
        <p className="max-w-[280px] text-[13px] leading-relaxed text-on-surface-secondary">
          Supabase is not configured in this environment, so live NETFLIX AI discovery is
          currently unavailable.
        </p>
      </div>
    );
  } else if (!authReady) {
    bodyOverride = (
      <div className="flex h-full items-center justify-center">
        <LoadingSpinner label="Checking your session..." />
      </div>
    );
  } else if (!isAuthenticated || !hasSessionToken || requiresAuthOverride) {
    bodyOverride = (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-surface-card text-primary">
          <Lock size={22} aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-[17px] font-bold tracking-tight text-white">
            Sign in to use NETFLIX AI
          </h2>
          <p className="mx-auto max-w-[300px] text-[13px] leading-[1.5] text-on-surface-secondary">
            NETFLIX AI is available to signed-in members for read-only catalog, cinema, and
            showtime discovery. Your private tickets are never shared with the AI.
          </p>
        </div>

        <div className="flex w-full max-w-[260px] flex-col gap-2.5 pt-1">
          <Link
            to={ROUTES.AUTH}
            state={{ from: pathname }}
            onClick={handleLinkNavigation}
            className="inline-flex min-h-[44px] items-center justify-center rounded bg-primary px-5 text-[14px] font-semibold text-white transition-colors duration-state-change hover:bg-accent-red-hover focus:outline-none focus:ring-2 focus:ring-primary/70 focus:ring-offset-2 focus:ring-offset-surface"
          >
            Sign In / Register
          </Link>
          <Link
            to={ROUTES.MY_BOOKINGS}
            onClick={handleLinkNavigation}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded border border-outline bg-surface-card px-4 text-[13px] font-semibold text-on-surface-secondary transition-colors duration-state-change hover:border-white/25 hover:bg-surface-elevated hover:text-white focus:outline-none focus:ring-2 focus:ring-primary/60"
          >
            <Ticket size={15} className="text-vip-gold" aria-hidden="true" />
            View My Bookings
          </Link>
        </div>
      </div>
    );
  }

  // Show live countdown on 429 errors and hold Retry until cooldown clears
  const effectiveError = error
    ? error.isRateLimit && cooldownRemaining > 0
      ? {
          ...error,
          message: error.isQuota
            ? `The free-tier AI quota is temporarily reached. Please wait ${cooldownRemaining}s before trying again.`
            : `Too many requests. Please wait ${cooldownRemaining}s before sending another message.`,
          retryable: false,
        }
      : {
          ...error,
          retryable: Boolean(error.retryable && lastFailedMessage && cooldownRemaining === 0),
        }
    : null;

  return (
    <>
      {open && (
        <Suspense fallback={<PanelSuspenseFallback />}>
          <AiChatPanel
            messages={messages}
            draft={draft}
            onDraftChange={setDraft}
            onSendMessage={handleSend}
            onSelectSuggestion={handleSelectSuggestion}
            onRequestClear={() => setConfirmClearOpen(true)}
            onConfirmClear={handleConfirmClear}
            onCancelClear={() => setConfirmClearOpen(false)}
            confirmClearOpen={confirmClearOpen}
            onClose={handleClose}
            onRetry={handleRetry}
            loading={loading}
            error={effectiveError}
            disabled={cooldownRemaining > 0}
            privacyExpanded={privacyState.expanded}
            onTogglePrivacy={handleTogglePrivacy}
            statusNotice=""
            bodyOverride={bodyOverride}
          />
        </Suspense>
      )}

      <AiChatLauncher ref={launcherRef} open={open} onClick={handleToggle} />
    </>
  );
}
