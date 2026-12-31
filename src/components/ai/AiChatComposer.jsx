import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Send } from 'lucide-react';
import { AI_MAX_MESSAGE_CHARS } from '../../utils/aiChat';
import { cn } from '../../utils/formatters';

const AiChatComposer = forwardRef(function AiChatComposer(
  {
    value,
    onChange,
    onSubmit,
    disabled = false,
    loading = false,
    placeholder = 'Ask anything...',
    className,
  },
  ref
) {
  const textareaRef = useRef(null);

  useImperativeHandle(ref, () => ({
    focus: (opts) => textareaRef.current?.focus(opts),
  }));

  const currentValue = typeof value === 'string' ? value : '';
  const length = currentValue.length;
  const trimmed = currentValue.trim();
  const canSend = !disabled && !loading && trimmed.length > 0 && length <= AI_MAX_MESSAGE_CHARS;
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
    <div className={cn('shrink-0 border-t border-white/[0.06] bg-[#141417] px-3.5 pt-2.5 sm:px-4', className)}>
      <form
        onSubmit={handleFormSubmit}
        className="flex items-end gap-2 rounded-2xl border border-white/12 bg-[#1e1e24] p-1.5 pl-4 shadow-[0_8px_28px_rgba(0,0,0,0.42)] transition-colors duration-150 focus-within:border-[#E50914]/65"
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
          aria-describedby="netflix-ai-char-count"
          className="max-h-[108px] min-h-[38px] flex-1 resize-none border-0 bg-transparent px-0 py-2 text-[14px] leading-[1.4] text-white placeholder:text-[#868692] focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label={loading ? 'Sending message' : 'Send message'}
          className={cn(
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E50914] to-[#b20710] text-white shadow-[0_4px_14px_rgba(229,9,20,0.35)] transition-transform duration-150 hover:scale-[1.03] active:scale-95',
            'focus:outline-none focus:ring-2 focus:ring-[#E50914]/70',
            'disabled:cursor-not-allowed disabled:bg-[#2a2a32] disabled:bg-none disabled:text-[#7c7c88] disabled:shadow-none disabled:hover:scale-100'
          )}
        >
          <Send size={17} strokeWidth={2.1} aria-hidden="true" />
        </button>
      </form>

      <div className="mt-1.5 flex items-center justify-between gap-2 px-1 pb-0.5">
        <p className="truncate text-[10.5px] text-[#7c7c88]">
          Shift+Enter for newline · Avoid sharing private info
        </p>
        <span
          id="netflix-ai-char-count"
          aria-live="polite"
          className={cn(
            'shrink-0 text-[10.5px] font-medium tabular-nums',
            nearLimit ? 'text-[#E50914]' : 'text-[#7c7c88]'
          )}
        >
          {length}/{AI_MAX_MESSAGE_CHARS}
        </span>
      </div>
    </div>
  );
});

export default AiChatComposer;
