import { getAvatarPreset } from '../../utils/profileSelection';
import { cn } from '../../utils/formatters';

/**
 * Shared viewer avatar tile for navbar, profile picker, dropdown, and Account Center.
 * Uses local portraits or crisp CSS/SVG icon tiles (zero external URLs).
 */
export default function ProfileAvatar({ presetId, name = 'Profile', className = 'h-8 w-8 rounded-[6px]' }) {
  const preset = getAvatarPreset(presetId);

  if (preset.kind === 'image' && preset.image) {
    return (
      <img
        src={preset.image}
        alt={name}
        className={cn('shrink-0 object-cover select-none', className)}
      />
    );
  }

  if (preset.kind === 'kids') {
    return (
      <span
        style={{ background: preset.bg }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center font-black tracking-tight text-white shadow-inner select-none',
          className
        )}
        aria-label={name}
      >
        <span className="text-[0.38em] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
          kids
        </span>
      </span>
    );
  }

  return (
    <span
      style={{ background: preset.bg }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center text-white select-none',
        className
      )}
      aria-label={name}
    >
      <svg viewBox="0 0 48 48" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
        <circle cx="16" cy="18" r="2.8" fill="currentColor" />
        <circle cx="32" cy="18" r="2.8" fill="currentColor" />
        <path
          d="M14 28.5C17.2 33.5 28.5 34.5 35 28"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
