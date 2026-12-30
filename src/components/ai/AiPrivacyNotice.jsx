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
      aria-label="AI privacy notice"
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
        aria-label={expanded ? 'Collapse privacy details' : 'Expand privacy details'}
        className="flex min-h-[32px] w-full items-center justify-between gap-2 rounded text-left focus:outline-none focus:ring-2 focus:ring-vip-gold/60"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ShieldAlert size={16} className="shrink-0 text-vip-gold" aria-hidden="true" />
          <span className="truncate text-[12px] font-semibold text-vip-gold-text">
            AI Privacy Notice
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-vip-gold">
          <span>Privacy details</span>
          {expanded ? (
            <ChevronUp size={15} aria-hidden="true" />
          ) : (
            <ChevronDown size={15} aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded && (
        <p
          id="ai-privacy-notice-body"
          className="mt-2 text-[12px] leading-[1.45] text-vip-gold-text/90"
        >
          Messages are processed by Google&apos;s Gemini AI service. Depending on Google&apos;s
          applicable terms and data settings, messages may be reviewed or used to improve models.
          Do not enter passwords, PINs, payment-card details, contact details, booking references,
          or ticket QR tokens. Private booking details and printable tickets are handled separately
          and are not sent to the AI. View them in{' '}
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
