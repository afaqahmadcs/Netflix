import { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Film, Play } from 'lucide-react';
import { Badge, Button, LoadingSpinner } from '../common';
import { EMBED_STATUS_META, formatTrailerType } from '../../utils/formatters';
import { buildYouTubeEmbedUrl, buildYouTubeWatchUrl } from '../../utils/youtube';

/**
 * Responsive 16:9 YouTube trailer player using strict `youtube-nocookie.com` embeds.
 * - Never injects raw HTML or unvalidated URLs.
 * - Never auto-updates `embed_status` in Supabase.
 * - Always provides a direct "Watch on YouTube" fallback link.
 */
export default function TrailerPlayer({ trailer, titleName, autoFocusNotice = false }) {
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const videoId = trailer?.youtubeVideoId || null;
  const embedUrl = videoId ? buildYouTubeEmbedUrl(videoId) : null;
  const watchUrl = videoId ? buildYouTubeWatchUrl(videoId) : trailer?.youtubeUrl || null;
  const status = trailer?.embedStatus || 'unverified';
  const statusMeta = EMBED_STATUS_META[status] || EMBED_STATUS_META.unverified;
  const isBlockedStatus = status === 'restricted' || status === 'unavailable';
  const canAttemptEmbed = Boolean(embedUrl && !isBlockedStatus);

  useEffect(() => {
    setIframeLoaded(false);
  }, [trailer?.id, videoId]);

  if (!trailer) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-md border border-outline bg-surface-secondary px-6 text-center">
        <Film size={32} className="mb-3 text-muted" />
        <p className="text-title-md font-semibold text-white">No trailer available yet</p>
        <p className="mt-1 max-w-sm text-body-sm text-on-surface-secondary">
          {titleName
            ? `A verified YouTube trailer has not been added for ${titleName} yet.`
            : 'No trailer has been attached to this title yet.'}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      {/* 16:9 Player Frame */}
      <div className="relative aspect-video w-full overflow-hidden rounded-md border border-outline bg-black">
        {canAttemptEmbed ? (
          <>
            {!iframeLoaded && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d0d0e]">
                <LoadingSpinner label="Loading YouTube trailer..." className="py-0" />
              </div>
            )}
            <iframe
              key={videoId}
              src={embedUrl}
              width="100%"
              height="100%"
              title={trailer.title || `${titleName || 'Netflix'} trailer`}
              className="border-0"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                height: '100%',
                minWidth: '100%',
                minHeight: '100%',
                maxWidth: 'none',
                maxHeight: 'none',
                border: 0,
              }}
              loading="eager"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              onLoad={() => setIframeLoaded(true)}
            />
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#141414] px-6 text-center">
            <AlertTriangle size={32} className="text-amber-400" />
            <div>
              <p className="text-title-md font-semibold text-white">
                {status === 'unavailable'
                  ? 'This trailer is unavailable'
                  : status === 'restricted'
                    ? 'Embedded playback is restricted'
                    : 'Unable to embed this trailer'}
              </p>
              <p className="mt-1 max-w-md text-body-sm text-on-surface-secondary">
                {status === 'restricted'
                  ? 'The uploader disabled embedded playback outside YouTube. Watch it directly on YouTube.'
                  : 'The stored YouTube video ID could not be embedded safely in the player.'}
              </p>
            </div>
            {watchUrl && (
              <a href={watchUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="primary" size="md">
                  <Play size={16} fill="currentColor" />
                  Watch on YouTube
                </Button>
              </a>
            )}
          </div>
        )}
      </div>

      {/* Metadata + Truthful Status Bar + YouTube Fallback */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline/70 bg-surface-card/60 px-3.5 py-2.5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[14px] font-semibold text-white">
              {trailer.title}
            </p>
            <Badge variant="default">{formatTrailerType(trailer.trailerType)}</Badge>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          </div>
          {status === 'unverified' && (
            <p className="text-[11px] text-on-surface-secondary">
              {autoFocusNotice
                ? 'Playback has not been verified yet. If YouTube blocks embedding, use Watch on YouTube.'
                : 'If the player shows an error or playback restriction, open the trailer directly on YouTube.'}
            </p>
          )}
        </div>

        {watchUrl && (
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded border border-outline bg-surface-secondary px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:border-white/50 hover:bg-surface-elevated"
          >
            Watch on YouTube
            <ExternalLink size={13} />
          </a>
        )}
      </div>
    </div>
  );
}
