import { Link } from 'react-router-dom';
import { cn } from '../../utils/formatters';

const LOGO_ASSETS = {
  horizontal: '/assets/branding/netflix-logo.png',
  footer: '/assets/branding/netflix-logo-footer.png',
  compact: '/assets/branding/netflix-mark.png',
};

const HORIZONTAL_SIZES = {
  sm: 'h-6 sm:h-7',
  md: 'h-7 sm:h-8',
  lg: 'h-9 sm:h-10',
};

const COMPACT_SIZES = {
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

/**
 * Netflix SVG brand mark and wordmark system.
 * Variants:
 * - "horizontal" (default): NETFLIX wordmark (navbar)
 * - "footer": harmonized monochrome-white + crimson hairline arc lockup (footer)
 * - "compact": folded-ribbon CV monogram only (mobile / tight spaces)
 */
export default function Logo({
  to = '/',
  size = 'md',
  variant = 'horizontal',
  showAdminTag = false,
  className,
}) {
  const src = LOGO_ASSETS[variant] || LOGO_ASSETS.horizontal;
  const isCompact = variant === 'compact';

  return (
    <Link
      to={to}
      aria-label="Netflix Home"
      className={cn(
        'inline-flex items-center gap-2 select-none group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm',
        className
      )}
    >
      <img
        src={src}
        alt="Netflix"
        className={cn(
          'w-auto object-contain transition-transform duration-state-change group-hover:opacity-95',
          isCompact ? COMPACT_SIZES[size] || COMPACT_SIZES.md : HORIZONTAL_SIZES[size] || HORIZONTAL_SIZES.md
        )}
      />
      {showAdminTag && (
        <span className="rounded-sm border border-primary/35 bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
          Admin
        </span>
      )}
    </Link>
  );
}
