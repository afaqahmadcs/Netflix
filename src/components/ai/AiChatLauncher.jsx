import { forwardRef } from 'react';
import { cn } from '../../utils/formatters';

function NetflixNMark({ className }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 13V3H5.6L10.4 9.7V3H12.5V13H10.4L5.6 6.3V13H3.5Z" fill="currentColor" />
    </svg>
  );
}

const AiChatLauncher = forwardRef(function AiChatLauncher(
  { open = false, onClick, className },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-controls={open ? 'netflix-ai-panel' : undefined}
      aria-label={open ? 'Close NETFLIX AI assistant' : 'Open NETFLIX AI assistant'}
      className={cn(
        // Positioned above mobile bottom navigation dock with safe-area clearance;
        // solid surface on mobile avoids costly backdrop-blur repaints during scroll/open
        'fixed bottom-[calc(max(14px,env(safe-area-inset-bottom,14px))+72px)] right-3.5 z-[60] flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#161618] text-white shadow-[0_12px_32px_rgba(0,0,0,0.72)] transition-transform duration-150 hover:border-white/30 hover:bg-surface-card active:scale-95',
        // Desktop pill presentation bottom-right
        'md:bottom-6 md:right-6 md:h-11 md:w-auto md:gap-2.5 md:bg-[#1b1b1d]/95 md:px-4 md:backdrop-blur-md',
        // Hide floating launcher on mobile while full-screen panel is open; keep desktop pill visible
        open && 'hidden md:flex',
        'focus:outline-none focus:ring-2 focus:ring-primary/70 focus:ring-offset-2 focus:ring-offset-surface',
        'print:hidden',
        className
      )}
    >
      <span className="relative flex items-center justify-center">
        <NetflixNMark className="h-4 w-4 text-primary" />
        <span
          className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-primary ring-2 ring-[#1b1b1d]"
          aria-hidden="true"
        />
      </span>
      <span className="hidden text-[13px] font-semibold tracking-tight md:inline">
        Ask AI
      </span>
    </button>
  );
});

export default AiChatLauncher;
