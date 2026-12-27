import { useEffect, useState } from 'react';
import { Modal } from '../common';
import { cn, formatTrailerType } from '../../utils/formatters';
import TrailerPlayer from './TrailerPlayer';

/**
 * Full-width cinematic modal wrapping `TrailerPlayer` with optional multi-trailer switching.
 */
export default function TrailerPlayerModal({ movie, initialTrailer = null, open, onClose }) {
  const trailers = movie?.trailers || [];
  const [activeTrailerId, setActiveTrailerId] = useState(
    initialTrailer?.id || movie?.primaryTrailer?.id || trailers[0]?.id || null
  );

  useEffect(() => {
    if (!open) return;
    setActiveTrailerId(
      initialTrailer?.id || movie?.primaryTrailer?.id || trailers[0]?.id || null
    );
  }, [open, movie?.id, initialTrailer?.id]);

  if (!open || !movie) return null;

  const activeTrailer =
    trailers.find((t) => t.id === activeTrailerId) ||
    initialTrailer ||
    movie.primaryTrailer ||
    trailers[0] ||
    null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${movie.title} — Trailer`}
      maxWidth="max-w-4xl"
      className="border-outline bg-surface-secondary p-4 sm:p-6"
    >
      <div className="space-y-4">
        <TrailerPlayer trailer={activeTrailer} titleName={movie.title} autoFocusNotice />

        {trailers.length > 1 && (
          <div className="space-y-2 border-t border-outline pt-3">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-on-surface-secondary">
              More Trailers &amp; Videos ({trailers.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {trailers.map((t) => {
                const isSelected = activeTrailer?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTrailerId(t.id)}
                    className={cn(
                      'rounded border px-3 py-1.5 text-left text-[12px] font-medium transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/15 text-white'
                        : 'border-outline bg-surface-card text-on-surface-secondary hover:border-white/40 hover:text-white'
                    )}
                  >
                    <span className="block truncate max-w-[260px]">{t.title}</span>
                    <span className="text-[10px] text-muted">{formatTrailerType(t.trailerType)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
