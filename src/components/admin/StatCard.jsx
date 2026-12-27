import { cn } from '../../utils/formatters';

const ACCENT_STYLES = {
  red: 'from-[#E50914]/18 via-[#181818] to-[#181818] text-[#E50914]',
  amber: 'from-amber-500/15 via-[#181818] to-[#181818] text-amber-400',
  emerald: 'from-emerald-500/15 via-[#181818] to-[#181818] text-emerald-400',
  sky: 'from-sky-500/15 via-[#181818] to-[#181818] text-sky-400',
  slate: 'from-white/[0.08] via-[#181818] to-[#181818] text-[#e5e5e7]',
};

/**
 * Sleek dark Netflix-inspired KPI card with tabular numerals and subtle ambient accent.
 */
export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'slate',
  className,
}) {
  const accentCls = ACCENT_STYLES[accent] || ACCENT_STYLES.slate;
  const iconColor = accentCls.split(' ').pop();

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-br p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:shadow-[0_14px_36px_rgba(0,0,0,0.55)]',
        accentCls,
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[12.5px] font-medium uppercase tracking-[0.08em] text-[#a1a1aa]">
            {label}
          </p>
          <p className="text-[2rem] font-black leading-none tracking-tight tabular-nums text-white">
            {value}
          </p>
        </div>

        {Icon && (
          <div
            className={cn(
              'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/40 ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-105',
              iconColor
            )}
          >
            <Icon size={20} />
          </div>
        )}
      </div>

      {subtext && (
        <p className="mt-3 text-[12px] text-[#9e9ea6]">{subtext}</p>
      )}
    </div>
  );
}
