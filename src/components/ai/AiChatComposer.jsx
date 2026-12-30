import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ArrowUp } from 'lucide-react';
import { AI_MAX_MESSAGE_CHARS } from '../../utils/aiChat';
import { cn } from '../../utils/formatters';

const COUNTER_THRESHOLD = 400;

const AiChatComposer = forwardRef(function AiChatComposer(
  {
    value,
    onChange,
    onSubmit,
    disabled = false,
    loading = false,
    placeholder = 'Ask about movies, cinemas, or showtimes...',
    className,
  },
  ref
) {
  const textareaRef = useRef(null);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
  }));

  const currentValue = typeof value === 'string' ? value : '';
  const length = currentValue.length;
  const trimmed = currentValue.trim();
  const canSend = !disabled && !loading && trimmed.length > 0 && length <= AI_MAX_MESSAGE_CHARS;
  const showCounter = length >= COUNTER_THRESHOLD;
  const nearLimit = length >= AI_MAX_MESSAGE_CHARS - 20;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [currentValue]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      if (canSend) onSubmit?.();
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (canSend) onSubmit?.();
  };

  return (
    <div className={cn('shrink-0 border-t border-white/10 bg-[#070B0C]/95 px-3.5 pt-2.5 sm:px-4', className)}>
      <form
        onSubmit={handleFormSubmit}
        className="flex items-end gap-2 rounded-xl border border-outline bg-surface-card p-1.5 pl-3 transition-colors duration-state-change focus-within:border-white/30"
      >
        <label htmlFor="netflix-ai-composer" className="sr-only">
          Ask NETFLIX AI a question
        </label>
        <textarea
          ref={textareaRef}
          id="netflix-ai-composer"
          rows={1}
          value={currentValue}
          onChange={(e) => onChange?.(e.target.value.slice(0, AI_MAX_MESSAGE_CHARS))}
          onKeyDown={handleKeyDown}
          maxLength={AI_MAX_MESSAGE_CHARS}
          disabled={disabled}
          placeholder={placeholder}
          aria-describedby={showCounter ? 'netflix-ai-char-count' : undefined}
          className="max-h-[108px] min-h-[36px] flex-1 resize-none border-0 bg-transparent px-0 py-1.5 text-[14px] leading-[1.4] text-white placeholder:text-muted/80 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label={loading ? 'Sending message' : 'Send message'}
          className={cn(
            'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors duration-state-change hover:bg-accent-red-hover',
            'focus:outline-none focus:ring-2 focus:ring-primary/70 focus:ring-offset-2 focus:ring-offset-surface-card',
            'disabled:cursor-not-allowed disabled:bg-surface-elevated disabled:text-muted disabled:opacity-60'
          )}
        >
          <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </form>

      <div className="mt-1.5 flex items-center justify-between gap-2 pb-1">
        <p className="truncate text-[11px] text-muted">
          Read-only assistant · Private tickets stay in My Bookings
        </p>
        {showCounter && (
          <span
            id="netflix-ai-char-count"
            aria-live="polite"
            className={cn(
              'shrink-0 text-[11px] font-semibold tabular-nums',
              nearLimit ? 'text-primary' : 'text-vip-gold-text'
            )}
          >
            {length}/{AI_MAX_MESSAGE_CHARS}
          </span>
        )}
      </div>
    </div>
  );
});

export default AiChatComposer;
