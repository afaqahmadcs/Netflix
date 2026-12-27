import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../utils/formatters';

/**
 * 2026 Netflix translucent pill dropdown (matching reference frame_050 `Genres ▾`).
 */
export default function GenresDropdown({
  label = 'Genres',
  options = [], // [{ value, label }]
  value = '',
  onChange,
  allLabel,
  align = 'left',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const activeOption = options.find((opt) => opt.value === value);
  const displayLabel = activeOption ? activeOption.label : label;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-all duration-150 backdrop-blur-md',
          value
            ? 'border-white/50 bg-white/15 text-white'
            : 'border-white/25 bg-[#1b1b1d]/80 text-[#f0f0f2] hover:border-white/50 hover:bg-[#2a2a2d]/90'
        )}
      >
        <span>{displayLabel}</span>
        <ChevronDown
          size={14}
          className={cn('transition-transform duration-150', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className={cn(
            'absolute top-11 z-50 max-h-[360px] w-56 overflow-y-auto rounded-[12px] border border-white/15 bg-[#1a1a1c]/95 p-1.5 shadow-[0_24px_56px_rgba(0,0,0,0.92)] backdrop-blur-xl',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onClick={() => {
              onChange?.('');
              setOpen(false);
            }}
            className={cn(
              'flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-[13.5px] transition-colors',
              !value
                ? 'bg-white/10 font-semibold text-white'
                : 'text-[#d4d4d8] hover:bg-white/[0.07] hover:text-white'
            )}
          >
            <span>{allLabel || `All ${label}`}</span>
            {!value && <Check size={14} className="text-primary" />}
          </button>

          <div className="my-1 border-t border-white/[0.08]" />

          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange?.(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-[13.5px] transition-colors',
                  selected
                    ? 'bg-white/10 font-semibold text-white'
                    : 'text-[#d4d4d8] hover:bg-white/[0.07] hover:text-white'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check size={14} className="shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
