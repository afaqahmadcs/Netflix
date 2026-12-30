import { Link } from 'react-router-dom';
import { ArrowUpRight, Ticket } from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

export const INITIAL_AI_SUGGESTIONS = [
  { label: 'Find cinemas near Lahore', kind: 'prompt' },
  { label: 'Upcoming showtimes for Dune', kind: 'prompt' },
  { label: 'How does seat booking work?', kind: 'prompt' },
  { label: 'Any special screenings?', kind: 'prompt' },
  { label: 'Where are my tickets?', kind: 'link', to: ROUTES.MY_BOOKINGS },
];

export default function AiSuggestionChips({
  suggestions = INITIAL_AI_SUGGESTIONS,
  onSelectSuggestion,
  onNavigate,
  disabled = false,
  layout = 'wrap',
  className,
}) {
  const isScroll = layout === 'scroll';

  return (
    <div
      role="group"
      aria-label="Suggested questions"
      className={cn(
        isScroll
          ? 'no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-2'
          : 'flex flex-wrap items-center gap-2',
        className
      )}
    >
      {suggestions.map((item) => {
        if (item.kind === 'link') {
          return (
            <Link
              key={item.label}
              to={item.to || ROUTES.MY_BOOKINGS}
              onClick={onNavigate}
              className={cn(
                'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-vip-gold/35 bg-vip-surface px-3.5 py-2 text-[12px] font-semibold text-vip-gold-text transition-colors duration-state-change hover:border-vip-gold/60 hover:bg-vip-badge',
                'focus:outline-none focus:ring-2 focus:ring-primary/60'
              )}
            >
              <Ticket size={14} className="shrink-0 text-vip-gold" aria-hidden="true" />
              <span>{item.label}</span>
              <ArrowUpRight size={13} className="shrink-0 opacity-80" aria-hidden="true" />
            </Link>
          );
        }

        return (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={() => onSelectSuggestion?.(item.label)}
            className={cn(
              'inline-flex min-h-[40px] shrink-0 items-center rounded-full border border-outline bg-surface-card px-3.5 py-2 text-[12px] font-semibold text-on-surface-secondary transition-colors duration-state-change hover:border-white/25 hover:bg-surface-elevated hover:text-white',
              'focus:outline-none focus:ring-2 focus:ring-primary/60',
              'disabled:cursor-not-allowed disabled:opacity-50'
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
