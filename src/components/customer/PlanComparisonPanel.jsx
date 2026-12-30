import { Check, Info } from 'lucide-react';
import { cn } from '../../utils/formatters';

export const MEMBERSHIP_PLANS = [
  {
    id: 'discovery',
    name: 'Discovery',
    badge: 'Current Free Access',
    monthlyLabel: 'Free',
    accent: 'from-[#3f3f46] to-[#18181b]',
    quality: 'Standard',
    resolution: 'Up to 1080p trailers',
    profiles: 'Up to 5 profiles',
    features: [
      'Full catalog discovery & YouTube trailers',
      'Watchlist, likes, history & reviews',
      'Global theater discovery & 3D/2D seat selection',
      'AI cinema companion',
    ],
  },
  {
    id: 'standard',
    name: 'Standard',
    badge: 'Preview Tier',
    monthlyLabel: 'Simulated Plan',
    accent: 'from-[#1d4ed8] to-[#4c1d95]',
    quality: 'Great',
    resolution: '1080p Full HD (preview)',
    profiles: 'Up to 5 profiles',
    features: [
      'Everything in Discovery',
      'Priority watchlist organization preview',
      'Personalized recommendations & reviews',
      'Printable 2-sided cinema tickets',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    badge: 'Preview Tier',
    monthlyLabel: 'Simulated Plan',
    accent: 'from-[#7e22ce] to-[#e50914]',
    quality: 'Best',
    resolution: '4K + Spatial Audio (preview)',
    profiles: 'Up to 5 profiles',
    features: [
      'Everything in Standard',
      'Featured IMAX / Dolby Atmos discovery view',
      'Early event alerts preview',
      'Zero real billing or card storage',
    ],
  },
];

const STORAGE_PREFIX = 'netflix:preview-plan:';

export function getSavedPreviewPlanId(userId) {
  if (!userId || typeof window === 'undefined') return 'discovery';
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (MEMBERSHIP_PLANS.some((p) => p.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'discovery';
}

export function savePreviewPlanId(userId, planId) {
  if (!userId || typeof window === 'undefined') return;
  if (!MEMBERSHIP_PLANS.some((p) => p.id === planId)) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, planId);
  } catch {
    // ignore storage errors
  }
}

export default function PlanComparisonPanel({ selectedPlanId, onSelectPlan }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-950">
        <Info size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
        <span>
          Real paid billing and full feature-length streaming are not enabled on this platform
          (YouTube trailers only). Selecting a tier below only updates your local preview
          preference — <strong>no card is stored or charged</strong>.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {MEMBERSHIP_PLANS.map((plan) => {
          const active = selectedPlanId === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => onSelectPlan(plan.id)}
              aria-pressed={active}
              className={cn(
                'flex flex-col justify-between overflow-hidden rounded-xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#E50914]/60',
                active
                  ? 'border-[#E50914] bg-white shadow-md ring-1 ring-[#E50914]'
                  : 'border-black/15 bg-[#fafafa] hover:border-black/35'
              )}
            >
              <div>
                <div className={cn('bg-gradient-to-br p-3 text-white', plan.accent)}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-bold">{plan.name}</span>
                    {active && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#141414]">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-white/85">
                    {plan.resolution}
                  </p>
                </div>

                <div className="space-y-2 p-3 text-[11.5px] text-[#3f3f46]">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#71717a]">Access</p>
                    <p className="font-bold text-[#141414]">{plan.monthlyLabel}</p>
                  </div>
                  <ul className="space-y-1 border-t border-black/10 pt-1.5 leading-snug">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5">
                        <Check size={11} className="mt-0.5 shrink-0 text-[#E50914]" aria-hidden="true" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="border-t border-black/10 px-3 py-1.5 text-center text-[11.5px] font-bold">
                {active ? (
                  <span className="text-[#E50914]">Selected</span>
                ) : (
                  <span className="text-[#52525b]">Select Preview</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
