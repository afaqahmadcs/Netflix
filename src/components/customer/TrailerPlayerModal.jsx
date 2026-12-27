import { useEffect, useState } from 'react';
import FullscreenTrailerPlayer from './FullscreenTrailerPlayer';

/**
 * Launches the Netflix-style fullscreen cinema trailer player whenever any Play button is clicked.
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

  if (!activeTrailer) return null;

  return (
    <FullscreenTrailerPlayer
      trailer={activeTrailer}
      titleName={movie.title}
      onClose={onClose}
    />
  );
}
