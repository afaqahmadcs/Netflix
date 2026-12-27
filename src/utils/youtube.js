/**
 * Safe YouTube URL validation & video ID extraction.
 * Never accepts arbitrary iframe HTML or non-YouTube domains.
 */
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);

export function extractYouTubeVideoId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return null;

    let candidate = null;
    if (parsed.hostname.toLowerCase() === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      candidate = parsed.pathname.split('/')[2] || null;
    }

    return candidate && YOUTUBE_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function isValidYouTubeVideoId(videoId) {
  return typeof videoId === 'string' && YOUTUBE_ID_RE.test(videoId.trim());
}

export function buildYouTubeEmbedUrl(videoId) {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  return `https://www.youtube-nocookie.com/embed/${clean}?rel=0&modestbranding=1&autoplay=1`;
}

/**
 * Chromeless muted autoplay embed URL for Netflix-style hover & modal hero previews.
 * Uses enablejsapi=1 so our Mute/Unmute circular toggle can command the iframe via postMessage.
 */
export function buildYouTubePreviewEmbedUrl(videoId, { muted = true, loop = true } = {}) {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  const params = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    controls: '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    disablekb: '1',
    fs: '0',
    iv_load_policy: '3',
    enablejsapi: '1',
  });
  if (loop) {
    params.set('loop', '1');
    params.set('playlist', clean);
  }
  return `https://www.youtube-nocookie.com/embed/${clean}?${params.toString()}`;
}

/**
 * Send a player command with optional args (seekTo, setPlaybackRate, etc.) to an active YouTube iframe.
 */
export function sendYouTubeCommandWithArgs(iframeEl, func, args = []) {
  try {
    iframeEl?.contentWindow?.postMessage(
      JSON.stringify({
        event: 'command',
        func,
        args,
      }),
      'https://www.youtube-nocookie.com'
    );
  } catch {
    // Ignore cross-origin messaging errors gracefully
  }
}

/**
 * Send a player command (mute, unMute, pauseVideo, playVideo) to an active YouTube iframe without reloading it.
 */
export function sendYouTubeCommand(iframeEl, func) {
  sendYouTubeCommandWithArgs(iframeEl, func, []);
}

/**
 * Build a clean chromeless fullscreen embed URL controlled via our custom player bar.
 */
export function buildYouTubeFullscreenEmbedUrl(videoId) {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '0',
    controls: '0',
    rel: '0',
    loop: '1',
    playlist: clean,
    modestbranding: '1',
    playsinline: '1',
    iv_load_policy: '3',
    enablejsapi: '1',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
  });
  return `https://www.youtube-nocookie.com/embed/${clean}?${params.toString()}`;
}

/**
 * Send a mute/unmute command to an active YouTube iframe without reloading it.
 */
export function sendYouTubeMuteCommand(iframeEl, shouldMute) {
  sendYouTubeCommand(iframeEl, shouldMute ? 'mute' : 'unMute');
}

export function buildYouTubeWatchUrl(videoId) {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  return `https://www.youtube.com/watch?v=${clean}`;
}

export function buildYouTubeThumbnailUrl(videoId, quality = 'hqdefault') {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  const safeQuality = ['default', 'mqdefault', 'hqdefault', 'sddefault', 'maxresdefault'].includes(
    quality
  )
    ? quality
    : 'hqdefault';
  return `https://i.ytimg.com/vi/${clean}/${safeQuality}.jpg`;
}

export function isValidHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
