import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Flag,
  Gauge,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { claimActivePreview, releaseActivePreview } from '../../hooks/usePreviewSound';
import {
  buildYouTubeFullscreenEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  sendYouTubeCommand,
  sendYouTubeCommandWithArgs,
  sendYouTubeMuteCommand,
} from '../../utils/youtube';
import { cn } from '../../utils/formatters';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Fullscreen cinema-style player overlay matching the uploaded reference screenshot:
 * - Auto-hiding top bar (Back arrow + Flag/report broken trailer action).
 * - Full-bleed YouTube `youtube-nocookie.com` iframe controlled via postMessage API.
 * - Auto-hiding bottom bar: red progress rail, Play/Pause, -10s, +10s, Mute/Unmute,
 *   centered title name, Subtitles toggle, Speed menu, and Fullscreen toggle.
 */
export default function FullscreenTrailerPlayer({ trailer, titleName, posterUrl, onClose }) {
  const containerRef = useRef(null);
  const iframeRef = useRef(null);
  const idleTimerRef = useRef(null);
  const retryPlayTimerRef = useRef(null);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [iframeReady, setIframeReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);

  const videoId = trailer?.youtubeVideoId || null;
  const embedUrl = videoId ? buildYouTubeFullscreenEmbedUrl(videoId) : null;
  const watchUrl = videoId ? buildYouTubeWatchUrl(videoId) : trailer?.youtubeUrl || null;
  const instantPoster = posterUrl || (videoId ? buildYouTubeThumbnailUrl(videoId, 'hqdefault') : null);
  const status = trailer?.embedStatus || 'unverified';
  const isBlocked = status === 'restricted' || status === 'unavailable' || !embedUrl;

  const pokeControls = () => {
    setControlsVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      if (!speedOpen && !reportOpen && isPlaying) {
        setControlsVisible(false);
      }
    }, 3200);
  };

  useEffect(() => {
    pokeControls();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, speedOpen, reportOpen]);

  // Guarantee NO background hero/card/modal preview plays double audio behind fullscreen player
  useEffect(() => {
    claimActivePreview('fullscreen-player');
    return () => releaseActivePreview('fullscreen-player');
  }, []);

  // Auto-enter fullscreen AND lock to horizontal landscape on mobile immediately when Play opens
  useEffect(() => {
    const el = containerRef.current;
    const isMobileLike =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || window.matchMedia?.('(pointer: coarse)').matches);

    const lockLandscape = () => {
      if (!isMobileLike) return;
      try {
        window.screen?.orientation?.lock?.('landscape').catch(() => {});
      } catch {
        // iOS Safari & desktop browsers may not allow orientation.lock
      }
    };

    const unlockOrientation = () => {
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // Ignore unsupported orientation API
      }
    };

    if (el?.requestFullscreen && !document.fullscreenElement) {
      const req = el.requestFullscreen();
      if (req && typeof req.then === 'function') {
        req.then(lockLandscape).catch(() => lockLandscape());
      } else {
        lockLandscape();
      }
    } else if (document.fullscreenElement) {
      lockLandscape();
    } else {
      lockLandscape();
    }

    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        lockLandscape();
      } else {
        unlockOrientation();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      unlockOrientation();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  // Listen to YouTube IFrame API infoDelivery messages for progress bar sync
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== 'https://www.youtube-nocookie.com') return;
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.event === 'infoDelivery' && data.info) {
          if (typeof data.info.currentTime === 'number') setCurrentTime(data.info.currentTime);
          if (typeof data.info.duration === 'number' && data.info.duration > 0) {
            setDuration(data.info.duration);
          }
          if (typeof data.info.playerState === 'number') {
            if (data.info.playerState === 1) setIsPlaying(true);
            else if (data.info.playerState === 2 || data.info.playerState === 0) setIsPlaying(false);
          }
        }
      } catch {
        // Ignore unrelated postMessages
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Keyboard shortcuts (Space, Arrows, M, F, Escape)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        seekBy(10);
      } else if (e.key === 'ArrowLeft') {
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    setIframeReady(false);
    return () => {
      if (retryPlayTimerRef.current) clearTimeout(retryPlayTimerRef.current);
    };
  }, [videoId]);

  const handleIframeLoad = () => {
    setIframeReady(true);
    // Subscribe to YouTube infoDelivery updates and kick immediate playback
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        'https://www.youtube-nocookie.com'
      );
      sendYouTubeCommandWithArgs(iframeRef.current, 'addEventListener', ['onStateChange']);
      sendYouTubeCommand(iframeRef.current, 'playVideo');
      // One gentle retry for slow mobile decoders that ignore the first tick
      if (retryPlayTimerRef.current) clearTimeout(retryPlayTimerRef.current);
      retryPlayTimerRef.current = setTimeout(() => {
        sendYouTubeCommand(iframeRef.current, 'playVideo');
      }, 160);
    } catch {
      // Ignore cross-origin errors
    }
  };

  const togglePlay = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    sendYouTubeCommand(iframeRef.current, next ? 'playVideo' : 'pauseVideo');
    pokeControls();
  };

  const seekBy = (delta) => {
    const next = Math.max(0, duration > 0 ? Math.min(duration, currentTime + delta) : currentTime + delta);
    setCurrentTime(next);
    sendYouTubeCommandWithArgs(iframeRef.current, 'seekTo', [next, true]);
    pokeControls();
  };

  const handleScrub = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (duration > 0) {
      const target = ratio * duration;
      setCurrentTime(target);
      sendYouTubeCommandWithArgs(iframeRef.current, 'seekTo', [target, true]);
    }
    pokeControls();
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    sendYouTubeMuteCommand(iframeRef.current, next);
    pokeControls();
  };

  const handleSpeedSelect = (rate) => {
    setPlaybackRate(rate);
    setSpeedOpen(false);
    sendYouTubeCommandWithArgs(iframeRef.current, 'setPlaybackRate', [rate]);
    pokeControls();
  };

  const toggleCaptions = () => {
    const next = !captionsOn;
    setCaptionsOn(next);
    if (next) {
      sendYouTubeCommandWithArgs(iframeRef.current, 'loadModule', ['captions']);
      sendYouTubeCommandWithArgs(iframeRef.current, 'setOption', ['captions', 'track', { languageCode: 'en' }]);
    } else {
      sendYouTubeCommandWithArgs(iframeRef.current, 'unloadModule', ['captions']);
    }
    pokeControls();
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!document.fullscreenElement) {
      const req = el?.requestFullscreen?.();
      if (req && typeof req.then === 'function') {
        req
          .then(() => {
            if (typeof window !== 'undefined' && window.innerWidth < 900) {
              window.screen?.orientation?.lock?.('landscape').catch(() => {});
            }
          })
          .catch(() => {});
      }
    } else {
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // Ignore unsupported orientation API
      }
      document.exitFullscreen?.().catch(() => {});
    }
    pokeControls();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const remaining = duration > 0 ? Math.max(0, duration - currentTime) : 0;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${titleName || 'Trailer'}`}
      onMouseMove={pokeControls}
      onClick={(e) => {
        e.stopPropagation();
        pokeControls();
      }}
      className="fixed inset-0 z-[110] flex h-[100dvh] w-full select-none flex-col overflow-hidden bg-black text-white"
    >
      {/* Full-Bleed Video Layer */}
      {isBlocked ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <AlertTriangle size={40} className="text-amber-400" />
          <h2 className="text-2xl font-bold">
            {status === 'unavailable' ? 'This trailer is unavailable' : 'Embedded playback is restricted'}
          </h2>
          <p className="max-w-md text-[14px] text-[#b3b3b3]">
            This video cannot play directly inside the embedded frame. Open it directly on YouTube instead.
          </p>
          {watchUrl && (
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Watch on YouTube (opens in a new tab)"
              className="inline-flex items-center gap-2 rounded-md bg-[#E50914] px-5 py-2.5 text-[14.5px] font-semibold text-white hover:bg-[#f6121d]"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true" className="shrink-0 text-white">
                <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
              </svg>
              <span>Watch on YouTube</span>
              <ExternalLink size={14} aria-hidden="true" className="opacity-85" />
            </a>
          )}
        </div>
      ) : (
        <div className="relative flex h-full min-h-0 w-full flex-1 items-center justify-center overflow-hidden bg-black">
          <div className="relative h-full w-full">
            {/* Instant 0ms poster backdrop so users NEVER stare at a black box while YouTube initializes */}
            {instantPoster && !iframeReady && (
              <img
                src={instantPoster}
                alt=""
                aria-hidden="true"
                fetchPriority="high"
                decoding="sync"
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
            )}
            {!iframeReady && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/25">
                <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/25 border-t-[#E50914]" />
              </div>
            )}
            <iframe
              ref={iframeRef}
              key={videoId}
              src={embedUrl}
              width="100%"
              height="100%"
              loading="eager"
              fetchPriority="high"
              title={trailer?.title || `${titleName} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={handleIframeLoad}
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
              className={cn(
                'pointer-events-none transition-opacity duration-75',
                iframeReady ? 'opacity-100' : 'opacity-0'
              )}
            />
          </div>
          {/* Clean click shield so tapping toggles Play/Pause via our bar without popping YouTube's pause shelf */}
          <button
            type="button"
            aria-label={isPlaying ? 'Pause trailer' : 'Play trailer'}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              toggleFullscreen();
            }}
            className="absolute inset-0 z-10 cursor-pointer bg-transparent"
          />
        </div>
      )}

      {/* Top Gradient + Overlay Controls (Back arrow + Mobile Title + Flag) */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-4 pb-12 pt-[max(1rem,env(safe-area-inset-top))] transition-opacity duration-300 sm:px-7 sm:pt-5',
          controlsVisible ? 'opacity-100' : 'opacity-0'
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit fullscreen player"
            className="pointer-events-auto inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10 sm:h-11 sm:w-11"
          >
            <ArrowLeft size={26} strokeWidth={2.2} />
          </button>
          <p className="truncate text-[15px] font-semibold text-white drop-shadow sm:hidden">
            {titleName || trailer?.title}
          </p>
        </div>

        <div className="pointer-events-auto relative flex shrink-0 items-center gap-2">
          {watchUrl && (
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on YouTube"
              className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3.5 py-1.5 text-[12px] font-semibold text-white backdrop-blur-sm hover:border-white sm:inline-flex"
            >
              YouTube
              <ExternalLink size={12} />
            </a>
          )}
          <button
            type="button"
            onClick={() => setReportOpen((prev) => !prev)}
            aria-label="Playback help or report issue"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10 sm:h-11 sm:w-11"
          >
            <Flag size={22} strokeWidth={2} />
          </button>

          {reportOpen && (
            <div className="absolute right-0 top-14 w-64 rounded-xl border border-white/15 bg-[#1b1b1d]/95 p-3.5 text-[13px] shadow-2xl backdrop-blur-md">
              <p className="font-semibold text-white">Playback issue?</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#b3b3b3]">
                If YouTube shows an embed error or sign-in prompt, open the trailer directly on YouTube.
              </p>
              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1.5 font-semibold text-[#E50914] hover:underline"
                >
                  Open on YouTube <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Gradient + Cinema Controls Bar */}
      {!isBlocked && (
        <div
          className={cn(
            'absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/92 via-black/55 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-16 transition-opacity duration-300 sm:px-7 sm:pb-6',
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          )}
        >
          {/* Red Scrubber Progress Bar + Time */}
          <div className="mb-3 flex items-center gap-3 sm:mb-3.5">
            <div
              onClick={handleScrub}
              role="slider"
              aria-label="Seek trailer"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              className="group relative flex h-5 flex-1 cursor-pointer items-center"
            >
              <div className="h-[3.5px] w-full rounded-full bg-white/30 transition-all group-hover:h-[5px]">
                <div
                  className="relative h-full rounded-full bg-[#E50914]"
                  style={{ width: `${progressPct}%` }}
                >
                  <span className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#E50914] shadow-[0_0_8px_rgba(229,9,20,0.85)]" />
                </div>
              </div>
            </div>
            <span className="shrink-0 text-[12.5px] font-medium tabular-nums text-white/90">
              {duration > 0 ? formatTime(remaining) : 'Trailer'}
            </span>
          </div>

          {/* Main Control Row (even spread on mobile, 3-column centered title on laptop) */}
          <div className="flex items-center justify-between gap-2 sm:grid sm:grid-cols-[auto_1fr_auto] sm:gap-5">
            {/* Left Controls */}
            <div className="flex items-center gap-1.5 sm:gap-4">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10"
              >
                {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
              </button>

              <button
                type="button"
                onClick={() => seekBy(-10)}
                aria-label="Rewind 10 seconds"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10"
              >
                <RotateCcw size={23} strokeWidth={1.9} />
                <span className="pointer-events-none absolute text-[9px] font-bold">10</span>
              </button>

              <button
                type="button"
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10"
              >
                <RotateCw size={23} strokeWidth={1.9} />
                <span className="pointer-events-none absolute text-[9px] font-bold">10</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10"
              >
                {isMuted ? <VolumeX size={23} /> : <Volume2 size={23} />}
              </button>
            </div>

            {/* Center Title (desktop/laptop only — shown in top bar on mobile!) */}
            <p className="hidden truncate text-center text-[15px] font-semibold text-white/95 sm:block sm:text-[16px]">
              {titleName || trailer?.title}
            </p>

            {/* Right Controls */}
            <div className="relative flex items-center gap-1.5 sm:gap-4">
              <button
                type="button"
                onClick={toggleCaptions}
                aria-label="Toggle subtitles"
                className={cn(
                  'inline-flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-110 hover:bg-white/10',
                  captionsOn ? 'text-[#E50914]' : 'text-white'
                )}
              >
                <Subtitles size={23} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSpeedOpen((prev) => !prev)}
                  aria-label="Playback speed"
                  className="inline-flex h-10 items-center gap-1 rounded-full px-2 text-white transition-transform hover:scale-105 hover:bg-white/10"
                >
                  <Gauge size={22} />
                  {playbackRate !== 1 && (
                    <span className="text-[11px] font-bold">{playbackRate}×</span>
                  )}
                </button>
                {speedOpen && (
                  <div className="absolute bottom-12 right-0 w-28 rounded-xl border border-white/15 bg-[#1b1b1d]/95 p-1 shadow-2xl backdrop-blur-md">
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleSpeedSelect(s)}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[13px] font-medium hover:bg-white/10',
                          playbackRate === s ? 'text-[#E50914] font-bold' : 'text-white'
                        )}
                      >
                        <span>{s}×</span>
                        {s === 1 && <span className="text-[10px] text-[#a1a1aa]">Normal</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform hover:scale-110 hover:bg-white/10"
              >
                {isFullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
