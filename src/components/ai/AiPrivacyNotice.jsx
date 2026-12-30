import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

export default function AiPrivacyNotice({
  defaultExpanded = true,
  expanded: controlledExpanded,
  onToggle,
  onNavigate,
  className,
}) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isControlled = typeof controlledExpanded === 'boolean';
  const expanded = isControlled ? controlledExpanded : internalExpanded;

  const handleToggle = () => {
    if (typeof onToggle === 'function') {
      onToggle();
    } else {
      setInternalExpanded((prev) => !prev);
    }
  };

  return (
    <section
      aria-label="Google Gemini Free Tier privacy notice"
      className={cn(
        'shrink-0 border-b border-vip-gold/25 bg-vip-surface/95 px-3.5 py-2.5 sm:px-4',
        className
      )}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        aria-controls="ai-privacy-notice-body"
        aria-label={
          expanded
            ? 'Collapse Google Gemini Free Tier privacy notice'
            : 'Expand Google Gemini Free Tier privacy notice'
        }
        className="flex min-h-[32px] w-full items-center justify-between gap-2 rounded text-left focus:outline-none focus:ring-2 focus:ring-vip-gold/60"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ShieldAlert size={16} className="shrink-0 text-vip-gold" aria-hidden="true" />
          <span className="truncate text-[12px] font-semibold text-vip-gold-text">
            Google Gemini Free Tier · Privacy Notice
          </span>
        </span>
        {expanded ? (
          <ChevronUp size={16} className="shrink-0 text-vip-gold" aria-hidden="true" />
        ) : (
          <ChevronDown size={16} className="shrink-0 text-vip-gold" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <p
          id="ai-privacy-notice-body"
          className="mt-2 text-[12px] leading-[1.45] text-vip-gold-text/90"
        >
          NETFLIX AI is powered by Google Gemini Free Tier. Messages you send here may be
          reviewed by humans and used to improve Google models. Do not enter passwords, PINs,
          card numbers, phone numbers, email addresses, private booking reference codes, or
          ticket QR tokens. Your private booking details and printable tickets are never shared
          with the AI. View them in{' '}
          <Link
            to={ROUTES.MY_BOOKINGS}
            onClick={onNavigate}
            className="font-semibold text-vip-gold underline decoration-vip-gold/60 underline-offset-2 transition-colors hover:text-white focus:outline-none focus:ring-2 focus:ring-vip-gold/60"
          >
            My Bookings
          </Link>
          .
        </p>
      )}
    </section>
  );
}
