/**
 * 2026 Netflix rounded inset hero + card row loading skeletons (matching reference frame_026).
 */
export function HeroSkeleton() {
  return (
    <div className="px-[3.5%] pb-6 pt-3 sm:pb-8 sm:pt-4" aria-hidden="true">
      <div
        className="nf-shimmer mx-auto h-[56vh] min-h-[380px] max-h-[590px] w-full max-w-[2440px] rounded-[18px] border border-white/[0.05] sm:h-[62vh] sm:rounded-[20px] lg:h-[68vh] lg:max-h-[600px]"
        style={{ boxShadow: '10px 20px 32px 0 rgba(0, 0, 0, 0.45)' }}
      />
    </div>
  );
}

export function RowSkeleton({ count = 4 }) {
  return (
    <div className="space-y-3 px-[3.5%]" aria-hidden="true">
      <div className="nf-shimmer h-6 w-52 rounded-md" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="nf-shimmer aspect-video w-full rounded-[8px]" />
        ))}
      </div>
    </div>
  );
}

export default function HomePageSkeleton() {
  return (
    <div className="flex w-full flex-col gap-6 pb-16" aria-busy="true" aria-label="Loading catalog">
      <HeroSkeleton />
      <RowSkeleton count={4} />
      <RowSkeleton count={4} />
    </div>
  );
}
