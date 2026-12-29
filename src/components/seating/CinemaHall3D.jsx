import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import {
  computeHallGeometry,
  formatTierName,
  getSeatKey,
  getSeatLabel,
  getSeatVisualState,
  seatCanBeSelected,
} from '../../utils/seating';
import { formatMoneyMinor } from '../../utils/formatters';
import { isValidYouTubeVideoId, sendYouTubeCommand, sendYouTubeCommandWithArgs } from '../../utils/youtube';

function buildYouTubeScreenTrailerUrl(videoIds = [], startIndex = 0) {
  const clean = videoIds
    .map((id) => String(id || '').trim())
    .filter((id) => isValidYouTubeVideoId(id));
  if (clean.length === 0) return null;

  const safeStart = ((startIndex % clean.length) + clean.length) % clean.length;
  const activeId = clean[safeStart];
  // Use single video without playlist param so YouTube reliably fires playerState === 0 (ENDED)
  // AND our app auto-advances cleanly to the next trailer + syncs title & Book Tickets button!
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    controls: '0',
    rel: '0',
    loop: clean.length === 1 ? '1' : '0',
    playsinline: '1',
    modestbranding: '1',
    iv_load_policy: '3',
    disablekb: '1',
    fs: '0',
    enablejsapi: '1',
  });
  if (clean.length === 1) {
    params.set('playlist', activeId);
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }
  return `https://www.youtube-nocookie.com/embed/${activeId}?${params.toString()}`;
}

function createRowLabelTexture(label) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255, 224, 178, 0.9)';
  ctx.font = '700 68px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSconceWashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // Upper cone
  const up = ctx.createRadialGradient(128, 256, 4, 128, 80, 230);
  up.addColorStop(0, 'rgba(255, 220, 160, 0.92)');
  up.addColorStop(0.35, 'rgba(255, 185, 105, 0.42)');
  up.addColorStop(1, 'rgba(255, 150, 70, 0)');
  ctx.fillStyle = up;
  ctx.beginPath();
  ctx.moveTo(116, 256);
  ctx.lineTo(140, 256);
  ctx.lineTo(256, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  // Lower cone
  const down = ctx.createRadialGradient(128, 256, 4, 128, 430, 230);
  down.addColorStop(0, 'rgba(255, 220, 160, 0.92)');
  down.addColorStop(0.35, 'rgba(255, 185, 105, 0.45)');
  down.addColorStop(1, 'rgba(255, 150, 70, 0)');
  ctx.fillStyle = down;
  ctx.beginPath();
  ctx.moveTo(116, 256);
  ctx.lineTo(140, 256);
  ctx.lineTo(256, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRibbedWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b1615';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(255, 235, 215, 0.045)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x + 12, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarpetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171414';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i += 1) {
    const x = (i * 97) % 256;
    const y = (i * 53) % 256;
    const a = (i % 5) * 0.015;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,220,200,${a})` : `rgba(0,0,0,${a + 0.08})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const LOCAL_REEL_IMAGES = [
  '/assets/movies/eclipse-protocol.jpg',
  '/assets/movies/karakoram-ascent.jpg',
  '/assets/movies/iron-valkyrie.jpg',
  '/assets/movies/abyssal-station.jpg',
  '/assets/movies/midnight-expressway.jpg',
  '/assets/movies/emerald-crown.jpg',
];

function createCinemaScreenCanvas(movieTitle, cinemaName) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  return {
    canvas,
    ctx,
    movieTitle,
    cinemaName,
    reelImages: [],
    posterImg: null,
  };
}

function drawCoverImage(ctx, img, w, h, zoom = 1.06, panX = 0, panY = 0, alpha = 1) {
  if (!img || !img.width || !img.height || alpha <= 0.005) return;
  const imgRatio = img.width / img.height;
  const targetRatio = w / h;
  let drawW;
  let drawH;
  if (imgRatio > targetRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }
  const maxShiftX = Math.max(0, (drawW - w) / 2);
  const maxShiftY = Math.max(0, (drawH - h) / 2);
  const dx = (w - drawW) / 2 + panX * maxShiftX;
  const dy = (h - drawH) / 2 + panY * maxShiftY;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawScreenFrame(screenState, t, lightsDimmed, movieTitle, cinemaName) {
  const { ctx, canvas, reelImages, posterImg } = screenState;
  const w = canvas.width;
  const h = canvas.height;

  // Base dark cinematic frame
  ctx.fillStyle = '#07060a';
  ctx.fillRect(0, 0, w, h);

  const loadedReel = reelImages.filter((im) => im && im.complete && im.naturalWidth > 0);

  if (posterImg && posterImg.complete && posterImg.naturalWidth > 0 && movieTitle) {
    const zoom = 1.05 + Math.sin(t * 0.25) * 0.04;
    const panX = Math.sin(t * 0.18) * 0.6;
    drawCoverImage(ctx, posterImg, w, h, zoom, panX, 0, 1);
  } else if (loadedReel.length > 0) {
    // Smooth muted trailer reel: 5.5s per shot with 1.1s cross-dissolve & Ken Burns pan/zoom
    const shotDur = 5.5;
    const fadeDur = 1.1;
    const totalCycle = loadedReel.length * shotDur;
    const pos = t % totalCycle;
    const idx = Math.floor(pos / shotDur);
    const localT = pos - idx * shotDur;
    const nextIdx = (idx + 1) % loadedReel.length;
    const progress = localT / shotDur;

    const dir = idx % 2 === 0 ? 1 : -1;
    drawCoverImage(
      ctx,
      loadedReel[idx],
      w,
      h,
      1.04 + progress * 0.1,
      dir * (progress * 0.85 - 0.42),
      Math.sin(progress * Math.PI) * 0.2,
      1
    );

    if (localT > shotDur - fadeDur && loadedReel.length > 1) {
      const fade = (localT - (shotDur - fadeDur)) / fadeDur;
      const nextDir = nextIdx % 2 === 0 ? 1 : -1;
      drawCoverImage(
        ctx,
        loadedReel[nextIdx],
        w,
        h,
        1.04 + fade * 0.02,
        nextDir * -0.42,
        0,
        fade
      );
    }
  } else {
    // Instant animated gradient fallback before local stills finish decoding
    const shiftX = Math.sin(t * 0.45) * 140;
    const shiftY = Math.cos(t * 0.33) * 60;
    const glow1 = ctx.createRadialGradient(w * 0.38 + shiftX, h * 0.46 + shiftY, 20, w * 0.38 + shiftX, h * 0.46 + shiftY, 440);
    glow1.addColorStop(0, 'rgba(255, 196, 130, 0.7)');
    glow1.addColorStop(0.45, 'rgba(229, 9, 20, 0.28)');
    glow1.addColorStop(1, 'rgba(10, 10, 16, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, w, h);

    const glow2 = ctx.createRadialGradient(w * 0.68 - shiftX * 0.6, h * 0.42 - shiftY, 20, w * 0.68 - shiftX * 0.6, h * 0.42 - shiftY, 390);
    glow2.addColorStop(0, 'rgba(150, 205, 255, 0.45)');
    glow2.addColorStop(1, 'rgba(10, 10, 16, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle moving projector lens flare / vignette
  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.18, w * 0.5, h * 0.5, w * 0.62);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, lightsDimmed ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.46)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Subtle moving light sweep for unmistakable live motion
  const sweepX = ((t * 90) % (w + 400)) - 200;
  const sweep = ctx.createLinearGradient(sweepX - 160, 0, sweepX + 160, 0);
  sweep.addColorStop(0, 'rgba(255,255,255,0)');
  sweep.addColorStop(0.5, 'rgba(255,244,225,0.08)');
  sweep.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, w, h);

  // Soft film letterbox bars (2.39:1 scope feel)
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  // Subtle corner "NOW PLAYING · MUTED" badge inside screen
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.fillRect(w - 208, h - 68, 186, 26);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
  ctx.beginPath();
  ctx.arc(w - 192, h - 55, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MUTED PREVIEW REEL', w - 180, h - 55);

  // Optional clean title caption bottom-left
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  const caption = (movieTitle || cinemaName || 'NETFLIX CINEMA').toUpperCase();
  ctx.fillText(caption.length > 34 ? `${caption.slice(0, 34)}…` : caption, 26, h - 54);
}

const SECTION_LEATHER_COLORS = {
  standard: { color: 0x4d181a, roughness: 0.48, metalness: 0.08 }, // plush oxblood/burgundy leather (cinema ticketing.mp4)
  premium: { color: 0x6e3118, roughness: 0.42, metalness: 0.1 },   // warm cognac saddle suite
  suite: { color: 0x6e3118, roughness: 0.4, metalness: 0.12 },
  vip: { color: 0x2b1817, roughness: 0.34, metalness: 0.16 },       // deep mahogany-black VIP recliner
  gold_class: { color: 0x382315, roughness: 0.34, metalness: 0.2 },
};

const STATE_MATERIAL_SPEC = {
  selected: {
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.44,
    roughness: 0.32,
    metalness: 0.14,
  },
  held_me: {
    color: 0xe50914,
    emissive: 0xe50914,
    emissiveIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.15,
  },
  held_other: {
    color: 0x475569,
    emissive: 0x1e293b,
    emissiveIntensity: 0.18,
    roughness: 0.65,
    metalness: 0.05,
  },
  booked: {
    color: 0x161618,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.85,
    metalness: 0.02,
  },
  disabled: {
    color: 0x1f3a52,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.12,
    roughness: 0.55,
    metalness: 0.1,
  },
};

/**
 * Interactive 3D Luxury Cinema Auditorium built with Three.js.
 * Inspired directly by D:\CineVerse\Mobile view\cinema ticketing.mp4:
 * - Warm double-cone architectural sconce lights on ribbed acoustic walls
 * - Ascending terraced rows with subtle glowing step edges & metal aisle handrails
 * - Plush burgundy/cognac/VIP leather recliners with sculpted armrests & cupholders
 * - Glowing amber/gold selected seats
 * - Smooth camera swoop: Overview -> Focused Seat -> First-person View From Your Seat
 * - Drag/touch to look around 360° in Seat View or orbit in Overview
 */
export default function CinemaHall3D({
  seats = [],
  hall = {},
  cinemaName = '',
  movieTitle = '',
  posterUrl = null,
  screenVideoUrl = null,
  youtubeTrailerIds = [],
  trailerStartIndex = 0,
  selectedIds = [],
  focusedSeatKey = null,
  cameraMode = 'overview', // 'overview' | 'focus' | 'seatView'
  lightsDimmed = false,
  mode = 'showtime',
  currencyCode = 'PKR',
  currencyExponent = 0,
  onToggleSeat,
  onRequestSeatView,
  onRequestOverview,
  onTrailerEnded,
  onTrailerError,
  onWebGLUnavailable,
}) {
  const containerRef = useRef(null);
  const cssHostRef = useRef(null);
  const canvasHostRef = useRef(null);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const geometrySpec = useMemo(() => computeHallGeometry(seats, hall), [seats, hall]);
  const youtubeEmbedUrl = useMemo(
    () => buildYouTubeScreenTrailerUrl(youtubeTrailerIds, trailerStartIndex),
    [youtubeTrailerIds, trailerStartIndex]
  );

  // Refs for updating live YouTube trailer loop WITHOUT rebuilding the WebGL hall
  const youtubeUrlRef = useRef(youtubeEmbedUrl);
  const screenIframeRef = useRef(null);
  const syncScreenSourceRef = useRef(() => {});
  const lastAdvanceAtRef = useRef(0);
  const trailerCallbacksRef = useRef({ onTrailerEnded, onTrailerError });
  useEffect(() => {
    trailerCallbacksRef.current = { onTrailerEnded, onTrailerError };
  }, [onTrailerEnded, onTrailerError]);
  useEffect(() => {
    youtubeUrlRef.current = youtubeEmbedUrl;
    syncScreenSourceRef.current(youtubeEmbedUrl);
  }, [youtubeEmbedUrl]);

  // Keep latest reactive props inside refs so the WebGL loop NEVER rebuilds the scene on click/hover/toggle
  const onWebGLUnavailableRef = useRef(onWebGLUnavailable);
  useEffect(() => {
    onWebGLUnavailableRef.current = onWebGLUnavailable;
  }, [onWebGLUnavailable]);

  const stateRef = useRef({
    selectedSet: new Set(selectedIds),
    focusedSeatKey,
    cameraMode,
    lightsDimmed,
    mode,
    onToggleSeat,
    onRequestSeatView,
    onRequestOverview,
  });
  useEffect(() => {
    stateRef.current = {
      selectedSet: new Set(selectedIds),
      focusedSeatKey,
      cameraMode,
      lightsDimmed,
      mode,
      onToggleSeat,
      onRequestSeatView,
      onRequestOverview,
    };
  }, [selectedIds, focusedSeatKey, cameraMode, lightsDimmed, mode, onToggleSeat, onRequestSeatView, onRequestOverview]);

  const seatMaterialsRef = useRef(new Map());
  const seatMetaRef = useRef(new Map());
  const selectedGlowLightRef = useRef(null);
  const triggerCameraGoalRef = useRef(() => {});

  // Update camera smoothly whenever mode/focus changes
  useEffect(() => {
    triggerCameraGoalRef.current(cameraMode, focusedSeatKey);
  }, [cameraMode, focusedSeatKey]);

  // Update seat colors/emissive instantaneously when selection changes
  useEffect(() => {
    const selSet = new Set(selectedIds);
    for (const [key, entry] of seatMaterialsRef.current.entries()) {
      const seat = seatMetaRef.current.get(key);
      if (!seat) continue;
      const visualState = getSeatVisualState(seat, selSet, mode);
      const leather =
        SECTION_LEATHER_COLORS[String(seat.section_tier || 'standard').toLowerCase()] ||
        SECTION_LEATHER_COLORS.standard;

      if (visualState === 'available') {
        entry.cushion.color.setHex(leather.color);
        entry.cushion.emissive.setHex(0x000000);
        entry.cushion.emissiveIntensity = 0;
        entry.cushion.roughness = leather.roughness;
        entry.cushion.metalness = leather.metalness;
      } else {
        const spec = STATE_MATERIAL_SPEC[visualState] || STATE_MATERIAL_SPEC.booked;
        entry.cushion.color.setHex(spec.color);
        entry.cushion.emissive.setHex(spec.emissive);
        entry.cushion.emissiveIntensity = spec.emissiveIntensity;
        entry.cushion.roughness = spec.roughness;
        entry.cushion.metalness = spec.metalness;
      }
    }

    // Move warm amber point light above focused/last selected seat
    const light = selectedGlowLightRef.current;
    if (light) {
      const targetKey = focusedSeatKey || selectedIds[selectedIds.length - 1];
      const pos = geometrySpec.positions.find((p) => p.key === targetKey);
      if (pos && (selSet.has(targetKey) || cameraMode === 'focus')) {
        light.position.set(pos.x, pos.y + 1.35, pos.z + 0.25);
        light.intensity = 2.6;
      } else {
        light.intensity = 0;
      }
    }
  }, [selectedIds, focusedSeatKey, cameraMode, mode, geometrySpec.positions]);

  useEffect(() => {
    const container = canvasHostRef.current;
    const cssHost = cssHostRef.current;
    if (!container || !cssHost) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true,
        premultipliedAlpha: true,
      });
    } catch {
      onWebGLUnavailableRef.current?.();
      return undefined;
    }

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x090707, 1); // Opaque dark room everywhere EXCEPT alpha=0 screen cutout!
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    // Dedicated CSS3DRenderer mounted BEHIND the WebGL canvas so real depth-tested occlusion works!
    const cssRenderer = new CSS3DRenderer();
    cssRenderer.setSize(width, height);
    cssRenderer.domElement.style.position = 'absolute';
    cssRenderer.domElement.style.inset = '0';
    cssRenderer.domElement.style.pointerEvents = 'none';
    cssHost.appendChild(cssRenderer.domElement);
    const cssScene = new THREE.Scene();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090707, 0.022);

    const camera = new THREE.PerspectiveCamera(
      52,
      width / height,
      0.1,
      90
    );

    const geo = geometrySpec;
    const {
      hallHalfWidth,
      frontRowZ,
      backWallZ,
      rowSpacingZ,
      stepRiseY,
      screenZ,
      screenWidth,
      screenHeight,
      screenY,
      ceilingHeight,
    } = geo;

    // Keep camera strictly inside the auditorium walls so it can NEVER go black outside the box
    const wallMargin = 0.65;
    const minCamX = -hallHalfWidth + wallMargin;
    const maxCamX = hallHalfWidth - wallMargin;
    const minCamZ = screenZ + wallMargin;
    const maxCamZ = backWallZ - wallMargin;
    const minCamY = 0.65;
    const maxCamY = ceilingHeight - 0.35;

    const clampCameraInsideHall = (vec) => {
      vec.x = THREE.MathUtils.clamp(vec.x, minCamX, maxCamX);
      vec.y = THREE.MathUtils.clamp(vec.y, minCamY, maxCamY);
      vec.z = THREE.MathUtils.clamp(vec.z, minCamZ, maxCamZ);
      return vec;
    };

    // Overview framing: safely inside front wall looking across terraced plush seats (cinema ticketing.mp4 00:00)
    const overviewTarget = new THREE.Vector3(
      0,
      (geo.rowCount - 1) * stepRiseY * 0.34 + 0.45,
      frontRowZ + (geo.rowCount - 1) * rowSpacingZ * 0.5
    );
    const overviewDefaultHeight = Math.min(maxCamY - 0.35, ceilingHeight * 0.66 + 1.4);
    const overviewPos = clampCameraInsideHall(
      new THREE.Vector3(0, overviewDefaultHeight, screenZ + 1.4)
    );
    const maxOrbitRadius = Math.max(
      Math.hypot(overviewPos.x - overviewTarget.x, overviewPos.z - overviewTarget.z),
      5.5
    );

    const camGoalPos = overviewPos.clone();
    const camGoalTarget = overviewTarget.clone();
    const camCurrentTarget = overviewTarget.clone();
    camera.position.copy(overviewPos);
    camera.lookAt(overviewTarget);

    // Interactive FULL 360° camera controls state
    let dragActive = false;
    let pointerDownPos = { x: 0, y: 0 };
    let pointerMoved = 0;
    let overviewYaw = 0;   // UNCLAMPED — full 360° continuous horizontal rotation!
    let overviewPitch = 0; // vertical tilt kept cleanly inside floor-to-ceiling envelope
    let overviewZoom = 1;
    let focusYaw = 0.65;   // UNCLAMPED — full 360° orbit around the focused seat!
    let focusPitch = 0.28;
    let focusDist = 3.2;
    let lookYaw = 0;       // UNCLAMPED — full 360° first-person look-around!
    let lookPitch = -0.02;
    let activeSeatWorld = null;
    const activePointers = new Map();
    let lastPinchDist = null;
    let lastPinchMid = null;
    let seatViewFovOffset = 0;
    let lastTapTime = 0;
    let lastTapPos = { x: 0, y: 0 };

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffead6, 0.42);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffe8c8, 0x1a0e0e, 0.48);
    scene.add(hemiLight);

    const overheadKey = new THREE.DirectionalLight(0xffdfb8, 0.78);
    overheadKey.position.set(2, ceilingHeight + 4, frontRowZ - 3);
    scene.add(overheadKey);

    const screenBounceLight = new THREE.PointLight(0xffcfa0, 1.8, 30, 1.5);
    screenBounceLight.position.set(0, screenY, screenZ + 2.2);
    scene.add(screenBounceLight);

    const selectedGlowLight = new THREE.PointLight(0xffaa2b, 0, 7.5, 1.8);
    scene.add(selectedGlowLight);
    selectedGlowLightRef.current = selectedGlowLight;

    // Disposable tracking
    const disposables = [];
    const track = (obj) => {
      disposables.push(obj);
      return obj;
    };

    // Textures
    const ribbedTex = track(createRibbedWallTexture());
    const carpetTex = track(createCarpetTexture());
    const sconceWashTex = track(createSconceWashTexture());

    // Materials
    const wallMat = track(
      new THREE.MeshStandardMaterial({
        map: ribbedTex,
        color: 0x3b2d28,
        roughness: 0.85,
        metalness: 0.08,
      })
    );
    const carpetMat = track(
      new THREE.MeshStandardMaterial({
        map: carpetTex,
        color: 0x261d1c,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const riserEdgeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x3b2d22,
        emissive: 0xffb766,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    const metalMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        roughness: 0.28,
        metalness: 0.86,
      })
    );
    const armrestMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e1818,
        roughness: 0.42,
        metalness: 0.14,
      })
    );
    const goldTrimMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.28,
        metalness: 0.82,
      })
    );
    const sconceBodyMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x161414,
        roughness: 0.35,
        metalness: 0.7,
      })
    );
    const sconceBulbMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b8,
      })
    );
    const sconceWashMat = track(
      new THREE.MeshBasicMaterial({
        map: sconceWashTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );

    // Room floor (front pit between screen and Row A)
    const frontFloorDepth = frontRowZ - screenZ + 1.5;
    const frontFloor = new THREE.Mesh(
      track(new THREE.BoxGeometry(hallHalfWidth * 2 + 0.5, 0.2, frontFloorDepth)),
      carpetMat
    );
    frontFloor.position.set(0, -0.1, screenZ + frontFloorDepth / 2);
    scene.add(frontFloor);

    // Terraced seating risers + warm step glow edges + row labels
    for (const rm of geo.rowMeta) {
      const stepDepth = rowSpacingZ + 0.12;
      const stepHeight = rm.y + 0.28;
      const riser = new THREE.Mesh(
        track(new THREE.BoxGeometry(hallHalfWidth * 2 + 0.4, stepHeight, stepDepth)),
        carpetMat
      );
      riser.position.set(0, rm.y - stepHeight / 2, rm.z + 0.1);
      scene.add(riser);

      // Subtle warm LED strip along step lip
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(hallHalfWidth * 2 - 0.8, 0.028, 0.035)),
        riserEdgeMat
      );
      strip.position.set(0, rm.y + 0.012, rm.z - stepDepth / 2 + 0.12);
      scene.add(strip);

      // Row labels painted on outer steps
      const labelTex = track(createRowLabelTexture(rm.rowLabel));
      const labelMat = track(
        new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      const labelGeo = track(new THREE.PlaneGeometry(0.45, 0.45));
      for (const side of [-1, 1]) {
        const lm = new THREE.Mesh(labelGeo, labelMat);
        lm.position.set(side * (hallHalfWidth - 0.55), rm.y + 0.03, rm.z - stepDepth / 2 + 0.35);
        lm.rotation.x = -Math.PI / 2;
        scene.add(lm);
      }
    }

    // Side acoustic walls, rear wall, front wall & ceiling as INWARD-FACING planes
    // (Prevents ever seeing a pitch-black outer wall face!)
    const roomLength = backWallZ - screenZ + 0.4;
    const roomCenterZ = (backWallZ + screenZ) / 2;
    const roomHeight = ceilingHeight + 0.8;
    const roomCenterY = roomHeight / 2 - 0.35;
    const roomWidth = hallHalfWidth * 2 + 0.2;

    const wallInnerMat = track(wallMat.clone());
    wallInnerMat.side = THREE.FrontSide;

    const leftWall = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomLength, roomHeight)),
      wallInnerMat
    );
    leftWall.position.set(-hallHalfWidth, roomCenterY, roomCenterZ);
    leftWall.rotation.y = Math.PI / 2; // faces +X (inside)
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomLength, roomHeight)),
      wallInnerMat
    );
    rightWall.position.set(hallHalfWidth, roomCenterY, roomCenterZ);
    rightWall.rotation.y = -Math.PI / 2; // faces -X (inside)
    scene.add(rightWall);

    const frontWallMat = track(
      new THREE.MeshStandardMaterial({ color: 0x100d0d, roughness: 0.92, side: THREE.FrontSide })
    );
    const frontWall = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomWidth, roomHeight)),
      frontWallMat
    );
    frontWall.position.set(0, roomCenterY, screenZ - 0.14);
    // faces +Z (inside)
    scene.add(frontWall);

    const backWall = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomWidth, roomHeight)),
      wallInnerMat
    );
    backWall.position.set(0, roomCenterY, backWallZ);
    backWall.rotation.y = Math.PI; // faces -Z (inside)
    scene.add(backWall);

    const ceilingMat = track(
      new THREE.MeshStandardMaterial({ color: 0x120f0f, roughness: 0.95, side: THREE.FrontSide })
    );
    const ceiling = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomWidth, roomLength)),
      ceilingMat
    );
    ceiling.position.set(0, ceilingHeight + 0.25, roomCenterZ);
    ceiling.rotation.x = Math.PI / 2; // faces -Y (down inside)
    scene.add(ceiling);

    // Soft projector beam cone from rear wall toward cinema screen (glows softly when Lights Off)
    const beamLen = backWallZ - screenZ - 0.3;
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffe4c4,
        transparent: true,
        opacity: 0.025,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const beamGeo = track(
      new THREE.CylinderGeometry(0.18, Math.min(screenWidth * 0.48, 5.2), beamLen, 20, 1, true)
    );
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, (ceilingHeight - 0.4 + screenY) / 2, (backWallZ + screenZ) / 2);
    beamMesh.rotation.x = Math.PI / 2 + Math.atan2(ceilingHeight - 0.4 - screenY, beamLen);
    beamMesh.renderOrder = 5;
    scene.add(beamMesh);

    // Architectural double-cone warm wall sconces (signature visual from cinema ticketing.mp4!)
    const sconceLights = [];
    const sconceCount = Math.max(4, Math.min(6, geo.rowCount));
    const sconceStartZ = screenZ + 2.8;
    const sconceEndZ = backWallZ - 1.6;
    const sconceGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 16));
    const capGeo = track(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 16));
    const washGeo = track(new THREE.PlaneGeometry(2.1, 3.8));

    for (let i = 0; i < sconceCount; i += 1) {
      const t = sconceCount === 1 ? 0.5 : i / (sconceCount - 1);
      const sz = sconceStartZ + t * (sconceEndZ - sconceStartZ);
      const floorAtZ = Math.max(0, ((sz - frontRowZ) / Math.max(rowSpacingZ, 1)) * stepRiseY);
      const sy = Math.min(ceilingHeight - 1.4, floorAtZ + 2.45);

      for (const side of [-1, 1]) {
        const wallInnerX = side * (hallHalfWidth - 0.2);

        const body = new THREE.Mesh(sconceGeo, sconceBodyMat);
        body.position.set(wallInnerX - side * 0.14, sy, sz);
        scene.add(body);

        const topCap = new THREE.Mesh(capGeo, sconceBulbMat);
        topCap.position.set(wallInnerX - side * 0.14, sy + 0.215, sz);
        scene.add(topCap);

        const botCap = new THREE.Mesh(capGeo, sconceBulbMat);
        botCap.position.set(wallInnerX - side * 0.14, sy - 0.215, sz);
        scene.add(botCap);

        const wash = new THREE.Mesh(washGeo, sconceWashMat);
        wash.position.set(wallInnerX - side * 0.02, sy, sz);
        wash.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(wash);

        // Add subtle warm point lights on alternating sconces for authentic leather sheen
        if (i % 2 === 0 || i === sconceCount - 1) {
          const pl = new THREE.PointLight(0xffb86c, 1.45, 9.5, 1.8);
          pl.position.set(wallInnerX - side * 0.55, sy, sz);
          scene.add(pl);
          sconceLights.push(pl);
        }
      }
    }

    // Metallic brushed aisle handrails running up both side staircases
    const railStart = new THREE.Vector3(0, 0.85, frontRowZ - 0.6);
    const railEnd = new THREE.Vector3(
      0,
      Math.max(0.85, (geo.rowCount - 1) * stepRiseY + 0.85),
      frontRowZ + (geo.rowCount - 1) * rowSpacingZ + 0.5
    );
    const railLen = railStart.distanceTo(railEnd);
    const railPitch = Math.atan2(railEnd.y - railStart.y, railEnd.z - railStart.z);
    const railGeo = track(new THREE.CylinderGeometry(0.032, 0.032, railLen, 10));
    for (const side of [-1, 1]) {
      const rx = side * (hallHalfWidth - 1.15);
      const rail = new THREE.Mesh(railGeo, metalMat);
      rail.position.set(rx, (railStart.y + railEnd.y) / 2, (railStart.z + railEnd.z) / 2);
      rail.rotation.x = Math.PI / 2 - railPitch;
      scene.add(rail);

      for (const frac of [0, 0.5, 1]) {
        const pz = railStart.z + frac * (railEnd.z - railStart.z);
        const py = railStart.y + frac * (railEnd.y - railStart.y);
        const post = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8)),
          metalMat
        );
        post.position.set(rx, py - 0.45, pz);
        scene.add(post);
      }
    }

    // Large Cinema Screen + masking frame
    const screenFrame = new THREE.Mesh(
      track(new THREE.BoxGeometry(screenWidth + 0.48, screenHeight + 0.42, 0.14)),
      track(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95 }))
    );
    screenFrame.position.set(0, screenY, screenZ - 0.08);
    scene.add(screenFrame);

    const screenCanvasState = createCinemaScreenCanvas(movieTitle, cinemaName);
    drawScreenFrame(screenCanvasState, 0, stateRef.current.lightsDimmed, movieTitle, cinemaName);
    const screenTex = track(new THREE.CanvasTexture(screenCanvasState.canvas));
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = track(
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    const screenMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(screenWidth, screenHeight)),
      screenMat
    );
    screenMesh.position.set(0, screenY, screenZ + 0.01);
    scene.add(screenMesh);

    // Depth-tested alpha=0 cutout material reveals the real CSS3D looping muted YouTube trailer
    // BEHIND the WebGL canvas while keeping seats/headrests/walls naturally occluding the video!
    const screenCutoutMat = track(
      new THREE.ShaderMaterial({
        vertexShader: `
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          void main() {
            gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
          }
        `,
        blending: THREE.NoBlending,
        depthTest: true,
        depthWrite: false,
        transparent: false,
        side: THREE.FrontSide,
      })
    );

    // Build CSS3D Cinema Screen wrapper holding the real muted looping YouTube playlist iframe
    const cssPixelW = 1280;
    const cssPixelH = Math.round(cssPixelW * (screenHeight / Math.max(screenWidth, 0.01)));
    const cssWrapper = document.createElement('div');
    cssWrapper.style.width = `${cssPixelW}px`;
    cssWrapper.style.height = `${cssPixelH}px`;
    cssWrapper.style.position = 'relative';
    cssWrapper.style.overflow = 'hidden';
    cssWrapper.style.background = '#090707';
    cssWrapper.style.pointerEvents = 'none';

    const iframeEl = document.createElement('iframe');
    iframeEl.width = '1280';
    iframeEl.height = '720';
    iframeEl.title = 'Auditorium Screen Trailer Loop';
    iframeEl.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframeEl.referrerPolicy = 'strict-origin-when-cross-origin';
    iframeEl.loading = 'eager';
    iframeEl.style.position = 'absolute';
    iframeEl.style.left = '50%';
    iframeEl.style.top = '50%';
    iframeEl.style.width = '1280px';
    iframeEl.style.height = '720px';
    const coverScale = Math.max(cssPixelW / 1280, cssPixelH / 720) * 1.02;
    iframeEl.style.transform = `translate(-50%, -50%) scale(${coverScale})`;
    iframeEl.style.border = '0';
    iframeEl.style.pointerEvents = 'none';
    iframeEl.addEventListener('load', () => {
      try {
        iframeEl.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
          'https://www.youtube-nocookie.com'
        );
        sendYouTubeCommandWithArgs(iframeEl, 'addEventListener', ['onStateChange']);
        sendYouTubeCommandWithArgs(iframeEl, 'addEventListener', ['onError']);
      } catch {
        // Ignore cross-origin handshake errors
      }
      sendYouTubeCommand(iframeEl, 'mute');
      sendYouTubeCommand(iframeEl, 'playVideo');
    });

    // Automatically advance to the next trailer when current video ENDS (0) or ERRORS (deleted/restricted)
    const onYouTubeMessage = (event) => {
      if (event.origin !== 'https://www.youtube-nocookie.com') return;
      if (event.source && iframeEl.contentWindow && event.source !== iframeEl.contentWindow) return;
      let payload = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      const now = performance.now();
      const canAdvance = now - lastAdvanceAtRef.current > 900;

      const isEnded =
        (payload.event === 'onStateChange' && payload.info === 0) ||
        (payload.event === 'infoDelivery' && payload.info?.playerState === 0);
      const isError =
        payload.event === 'onError' ||
        (payload.event === 'infoDelivery' && typeof payload.info?.errorCode === 'number');

      if (isEnded && canAdvance) {
        lastAdvanceAtRef.current = now;
        trailerCallbacksRef.current.onTrailerEnded?.();
      } else if (isError && canAdvance) {
        lastAdvanceAtRef.current = now;
        trailerCallbacksRef.current.onTrailerError?.(payload.info);
      }
    };
    window.addEventListener('message', onYouTubeMessage);
    cssWrapper.appendChild(iframeEl);
    screenIframeRef.current = iframeEl;

    const cssScreenObject = new CSS3DObject(cssWrapper);
    cssScreenObject.position.set(0, screenY, screenZ + 0.01);
    cssScreenObject.scale.set(screenWidth / cssPixelW, screenHeight / cssPixelH, 1);
    cssScene.add(cssScreenObject);

    const applyScreenSource = (nextYoutubeUrl) => {
      if (nextYoutubeUrl) {
        if (iframeEl.dataset.currentSrc !== nextYoutubeUrl) {
          iframeEl.dataset.currentSrc = nextYoutubeUrl;
          iframeEl.src = nextYoutubeUrl;
        }
        cssScreenObject.visible = true;
        screenMesh.material = screenCutoutMat;
        screenMesh.renderOrder = 999;
      } else {
        iframeEl.dataset.currentSrc = '';
        iframeEl.removeAttribute('src');
        cssScreenObject.visible = false;
        screenMesh.material = screenMat;
        screenMesh.renderOrder = 0;
      }
    };
    syncScreenSourceRef.current = applyScreenSource;
    applyScreenSource(youtubeUrlRef.current);

    // Preload local high-res cinema stills for 0ms muted trailer reel (no CORS, no external 403s!)
    let cancelled = false;
    screenCanvasState.reelImages = LOCAL_REEL_IMAGES.map((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    });

    // Optional real movie poster (used when attached to a live scheduled movie showtime)
    if (posterUrl && /^https?:\/\//i.test(posterUrl)) {
      const pImg = new Image();
      pImg.crossOrigin = 'anonymous';
      pImg.decoding = 'async';
      pImg.onload = () => {
        if (!cancelled) screenCanvasState.posterImg = pImg;
      };
      pImg.src = posterUrl;
    }

    // Optional real hosted MP4 video texture (always muted + looping + inline!)
    let videoEl = null;
    let videoTex = null;
    if (screenVideoUrl && (/^https?:\/\//i.test(screenVideoUrl) || screenVideoUrl.startsWith('/'))) {
      videoEl = document.createElement('video');
      videoEl.src = screenVideoUrl;
      videoEl.crossOrigin = 'anonymous';
      videoEl.muted = true;
      videoEl.defaultMuted = true;
      videoEl.loop = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;
      videoEl.play().catch(() => {});
      videoTex = track(new THREE.VideoTexture(videoEl));
      videoTex.colorSpace = THREE.SRGBColorSpace;
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;
    }

    // Shared plush recliner geometries (beveled leather cinema chair with cupholders!)
    const cushionGeo = track(new RoundedBoxGeometry(0.68, 0.2, 0.62, 3, 0.05));
    const backrestGeo = track(new RoundedBoxGeometry(0.7, 0.82, 0.22, 3, 0.065));
    const headrestGeo = track(new RoundedBoxGeometry(0.62, 0.24, 0.24, 3, 0.07));
    const footrestGeo = track(new RoundedBoxGeometry(0.64, 0.14, 0.34, 3, 0.04));
    const armGeo = track(new RoundedBoxGeometry(0.16, 0.36, 0.66, 2, 0.04));
    const cupOuterGeo = track(new THREE.CylinderGeometry(0.056, 0.05, 0.03, 14));
    const cupInnerGeo = track(new THREE.CylinderGeometry(0.042, 0.04, 0.035, 14));
    const baseGeo = track(new THREE.BoxGeometry(0.54, 0.26, 0.52));
    const cupInnerMat = track(new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.7 }));

    const clickableMeshes = [];
    seatMaterialsRef.current = new Map();
    seatMetaRef.current = new Map();

    // Build real DB seats
    for (const pos of geo.positions) {
      const { seat, key, x, y, z, yawRad } = pos;
      const tier = String(seat.section_tier || 'standard').toLowerCase();
      const isVip = tier === 'vip' || tier === 'gold_class';
      const isSuite = tier === 'suite' || tier === 'premium';
      const leather = SECTION_LEATHER_COLORS[tier] || SECTION_LEATHER_COLORS.standard;

      const chairGroup = new THREE.Group();
      chairGroup.position.set(x, y, z);
      chairGroup.rotation.y = yawRad;
      chairGroup.scale.set(isVip ? 1.12 : isSuite ? 1.07 : 1, 1, isVip ? 1.08 : 1);

      const cushionMat = track(
        new THREE.MeshStandardMaterial({
          color: leather.color,
          roughness: leather.roughness,
          metalness: leather.metalness,
        })
      );

      // Base pedestal
      const base = new THREE.Mesh(baseGeo, armrestMat);
      base.position.set(0, 0.13, 0);
      chairGroup.add(base);

      // Thick plush seat cushion
      const cushion = new THREE.Mesh(cushionGeo, cushionMat);
      cushion.position.set(0, 0.34, -0.02);
      cushion.userData = { seatKey: key };
      chairGroup.add(cushion);
      clickableMeshes.push(cushion);

      // Reclined plush backrest facing -Z (toward the screen!)
      const back = new THREE.Mesh(backrestGeo, cushionMat);
      back.position.set(0, 0.72, 0.25);
      back.rotation.x = 0.19;
      back.userData = { seatKey: key };
      chairGroup.add(back);
      clickableMeshes.push(back);

      // Sculpted headrest bolster
      const head = new THREE.Mesh(headrestGeo, cushionMat);
      head.position.set(0, 1.09, 0.3);
      head.rotation.x = 0.12;
      head.userData = { seatKey: key };
      chairGroup.add(head);
      clickableMeshes.push(head);

      // VIP / Suite footrest & brushed gold trim accent
      if (isVip || isSuite) {
        const foot = new THREE.Mesh(footrestGeo, cushionMat);
        foot.position.set(0, 0.28, -0.4);
        foot.rotation.x = -0.35;
        chairGroup.add(foot);
      }
      if (isVip) {
        const trim = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.62, 0.032, 0.04)),
          goldTrimMat
        );
        trim.position.set(0, 1.19, 0.18);
        chairGroup.add(trim);
      }

      // Wide plush armrests + cupholders (signature close-up detail from cinema ticketing.mp4 00:12!)
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(armGeo, armrestMat);
        arm.position.set(side * 0.42, 0.46, 0.02);
        chairGroup.add(arm);

        const cupOuter = new THREE.Mesh(cupOuterGeo, isVip ? goldTrimMat : metalMat);
        cupOuter.position.set(side * 0.42, 0.645, -0.18);
        chairGroup.add(cupOuter);

        const cupInner = new THREE.Mesh(cupInnerGeo, cupInnerMat);
        cupInner.position.set(side * 0.42, 0.65, -0.18);
        chairGroup.add(cupInner);
      }

      scene.add(chairGroup);
      seatMaterialsRef.current.set(key, { cushion: cushionMat, group: chairGroup });
      seatMetaRef.current.set(key, seat);
    }

    // Apply initial seat states immediately
    const initSel = stateRef.current.selectedSet;
    for (const [key, entry] of seatMaterialsRef.current.entries()) {
      const seat = seatMetaRef.current.get(key);
      if (!seat) continue;
      const visualState = getSeatVisualState(seat, initSel, stateRef.current.mode);
      if (visualState !== 'available') {
        const spec = STATE_MATERIAL_SPEC[visualState] || STATE_MATERIAL_SPEC.booked;
        entry.cushion.color.setHex(spec.color);
        entry.cushion.emissive.setHex(spec.emissive);
        entry.cushion.emissiveIntensity = spec.emissiveIntensity;
        entry.cushion.roughness = spec.roughness;
        entry.cushion.metalness = spec.metalness;
      }
    }

    // Compute camera goal from mode + seat key (STRICTLY clamped inside walls, FULL 360° yaw!)
    const applyCameraGoal = (nextMode, seatKey) => {
      const posEntry = geo.positions.find((p) => p.key === seatKey);

      if (nextMode === 'seatView' && posEntry) {
        activeSeatWorld = clampCameraInsideHall(
          new THREE.Vector3(posEntry.x, posEntry.y + 1.38, posEntry.z + 0.02)
        );
        // Aim naturally toward screen center even from outer corner seats
        const dx = 0 - activeSeatWorld.x;
        const dz = screenZ - activeSeatWorld.z;
        lookYaw = Math.atan2(dx, -dz);
        lookPitch = -0.01;
        seatViewFovOffset = 0;
        camGoalPos.copy(activeSeatWorld);
        camGoalTarget.set(0, screenY - 0.1, screenZ);
      } else if (nextMode === 'focus' && posEntry) {
        activeSeatWorld = null;
        const seatCenter = new THREE.Vector3(posEntry.x, posEntry.y + 0.65, posEntry.z + 0.05);
        const horiz = Math.cos(focusPitch) * focusDist;
        camGoalPos.set(
          seatCenter.x + Math.sin(focusYaw) * horiz,
          seatCenter.y + Math.sin(focusPitch) * focusDist + 0.4,
          seatCenter.z + Math.cos(focusYaw) * horiz
        );
        clampCameraInsideHall(camGoalPos);
        camGoalTarget.copy(seatCenter);
      } else {
        activeSeatWorld = null;
        // Full 360° continuous orbit around the auditorium center, scaled to stay strictly INSIDE walls
        const radius = maxOrbitRadius * overviewZoom;
        const angle = Math.PI + overviewYaw; // 0 yaw = front looking toward seats
        const rawX = overviewTarget.x + Math.sin(angle) * radius;
        const rawZ = overviewTarget.z + Math.cos(angle) * radius;
        const rawY = overviewDefaultHeight + overviewPitch * (ceilingHeight * 0.45);
        camGoalPos.set(rawX, rawY, rawZ);
        clampCameraInsideHall(camGoalPos);
        camGoalTarget.copy(overviewTarget);
      }
    };

    triggerCameraGoalRef.current = applyCameraGoal;
    applyCameraGoal(stateRef.current.cameraMode, stateRef.current.focusedSeatKey);

    // Raycaster & pointer interaction (mouse drag + touch drag + 2-finger pinch zoom!)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const pickSeat = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        return hits[0].object.userData?.seatKey || null;
      }
      return null;
    };

    const getPinchState = () => {
      const pts = [...activePointers.values()];
      if (pts.length < 2) return null;
      return {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
    };

    const applyHorizontalLookOrOrbit = (dx, dy) => {
      const curMode = stateRef.current.cameraMode;
      if (curMode === 'seatView' && activeSeatWorld) {
        // FULL 360° unclamped horizontal look-around
        lookYaw -= dx * 0.0058;
        lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0042, -0.62, 0.62);
      } else if (curMode === 'focus') {
        // FULL 360° unclamped orbit around the selected chair
        focusYaw -= dx * 0.0065;
        focusPitch = THREE.MathUtils.clamp(focusPitch + dy * 0.0045, 0.05, 0.95);
        applyCameraGoal('focus', stateRef.current.focusedSeatKey);
      } else {
        // FULL 360° unclamped orbit around the entire auditorium
        overviewYaw -= dx * 0.006;
        overviewPitch = THREE.MathUtils.clamp(overviewPitch + dy * 0.0045, -0.85, 0.4);
        applyCameraGoal('overview', null);
      }
    };

    const onPointerDown = (e) => {
      try {
        renderer.domElement.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size >= 2) {
        const pinch = getPinchState();
        lastPinchDist = pinch?.dist ?? null;
        lastPinchMid = pinch ? { x: pinch.midX, y: pinch.midY } : null;
        dragActive = false;
        return;
      }
      dragActive = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      pointerMoved = 0;
    };

    const onPointerMove = (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger gesture: simultaneous pinch-to-zoom AND full 360° drag orbit!
      if (activePointers.size >= 2) {
        const pinch = getPinchState();
        if (pinch) {
          if (lastPinchDist !== null) {
            const delta = (lastPinchDist - pinch.dist) * 0.004;
            if (stateRef.current.cameraMode === 'seatView') {
              seatViewFovOffset = THREE.MathUtils.clamp(seatViewFovOffset + delta * 18, -24, 18);
            } else if (stateRef.current.cameraMode === 'focus') {
              focusDist = THREE.MathUtils.clamp(focusDist + delta * 3.5, 2.0, 5.5);
              applyCameraGoal('focus', stateRef.current.focusedSeatKey);
            } else {
              overviewZoom = THREE.MathUtils.clamp(overviewZoom + delta, 0.45, 1.05);
              applyCameraGoal('overview', null);
            }
          }
          if (lastPinchMid !== null) {
            applyHorizontalLookOrOrbit(
              pinch.midX - lastPinchMid.x,
              pinch.midY - lastPinchMid.y
            );
          }
          lastPinchDist = pinch.dist;
          lastPinchMid = { x: pinch.midX, y: pinch.midY };
        }
        return;
      }

      if (dragActive) {
        const dx = e.clientX - pointerDownPos.x;
        const dy = e.clientY - pointerDownPos.y;
        pointerMoved += Math.abs(dx) + Math.abs(dy);
        pointerDownPos = { x: e.clientX, y: e.clientY };

        applyHorizontalLookOrOrbit(dx, dy);
        renderer.domElement.style.cursor = 'grabbing';
        setHoveredSeat(null);
        return;
      }

      if (e.pointerType === 'mouse' && stateRef.current.cameraMode !== 'seatView') {
        const key = pickSeat(e.clientX, e.clientY);
        if (key) {
          const seat = seatMetaRef.current.get(key);
          const selectable = seatCanBeSelected(seat, stateRef.current.mode);
          renderer.domElement.style.cursor = selectable ? 'pointer' : 'not-allowed';
          const rect = container.getBoundingClientRect();
          setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          setHoveredSeat(seat || null);
        } else {
          renderer.domElement.style.cursor = 'grab';
          setHoveredSeat(null);
        }
      }
    };

    const onPointerUp = (e) => {
      try {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore release errors
      }
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = null;
        lastPinchMid = null;
      }
      if (!dragActive) return;
      dragActive = false;
      renderer.domElement.style.cursor = 'grab';

      // Click/tap threshold: ignore real drag gestures
      if (pointerMoved < 8) {
        const now = performance.now();
        const isDoubleTap =
          now - lastTapTime < 320 &&
          Math.hypot(e.clientX - lastTapPos.x, e.clientY - lastTapPos.y) < 36;
        lastTapTime = now;
        lastTapPos = { x: e.clientX, y: e.clientY };

        const curMode = stateRef.current.cameraMode;
        if (curMode === 'seatView') {
          if (isDoubleTap) stateRef.current.onRequestOverview?.();
          return;
        }

        const key = pickSeat(e.clientX, e.clientY);
        if (key) {
          const seat = seatMetaRef.current.get(key);
          if (isDoubleTap && seat) {
            stateRef.current.onRequestSeatView?.(seat, key);
          } else if (seat && seatCanBeSelected(seat, stateRef.current.mode)) {
            stateRef.current.onToggleSeat?.(seat, key);
          }
        }
      }
    };

    const onPointerCancel = (e) => {
      activePointers.delete(e.pointerId);
      lastPinchDist = null;
      lastPinchMid = null;
      dragActive = false;
    };

    const onWheel = (e) => {
      e.preventDefault();
      const curMode = stateRef.current.cameraMode;
      // Horizontal trackpad swipe OR Shift+Wheel rotates FULL 360° in every mode!
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 || e.shiftKey) {
        const spin = e.shiftKey && Math.abs(e.deltaX) < 1 ? e.deltaY : e.deltaX;
        applyHorizontalLookOrOrbit(-spin * 0.65, 0);
        return;
      }

      if (curMode === 'seatView') {
        seatViewFovOffset = THREE.MathUtils.clamp(seatViewFovOffset + e.deltaY * 0.03, -24, 18);
      } else if (curMode === 'focus') {
        focusDist = THREE.MathUtils.clamp(focusDist + e.deltaY * 0.0022, 2.0, 5.5);
        applyCameraGoal('focus', stateRef.current.focusedSeatKey);
      } else {
        // Never allow zooming outside the front/back walls!
        overviewZoom = THREE.MathUtils.clamp(overviewZoom + e.deltaY * 0.0007, 0.45, 1.05);
        applyCameraGoal('overview', null);
      }
    };

    const onContextLost = (e) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      renderer.render(scene, camera);
      cssRenderer.render(cssScene, camera);
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cssRenderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);
    window.addEventListener('resize', onResize);

    // Animation loop (using performance.now() — no deprecated THREE.Clock!)
    let rafId = 0;
    let lastScreenDraw = -1;
    const startMs = performance.now();

    // Render frame 0 immediately so the canvas is never pitch black on initial mount
    camera.position.copy(camGoalPos);
    camera.lookAt(camGoalTarget);
    renderer.render(scene, camera);
    cssRenderer.render(cssScene, camera);

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const elapsed = (performance.now() - startMs) / 1000;
      const dimmed = stateRef.current.lightsDimmed;
      const isSeatView = stateRef.current.cameraMode === 'seatView';
      const isPortrait = camera.aspect < 0.9;

      // Smoothly adapt FOV for portrait mobile & interactive Seat View wheel/pinch zoom
      const baseFov = isSeatView
        ? isPortrait ? 72 : 66
        : isPortrait ? 68 : 54;
      const targetFov = isSeatView
        ? THREE.MathUtils.clamp(baseFov + seatViewFovOffset, 38, 86)
        : baseFov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.08);
        camera.updateProjectionMatrix();
      }

      // Smoothly dim / brighten house lights (signature transition from cinema ticketing.mp4)
      const targetAmbient = dimmed ? 0.16 : 0.48;
      const targetSconce = dimmed ? 0.48 : 1.65;
      const targetWash = dimmed ? 0.28 : 0.8;
      const targetBounce = dimmed ? 2.9 : 1.65;
      const targetBeam = youtubeUrlRef.current
        ? 0 // keep live YouTube trailer video frame 100% crisp with no hard cone rim
        : dimmed ? 0.06 : 0.015;

      ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, targetAmbient, 0.06);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, dimmed ? 0.2 : 0.52, 0.06);
      overheadKey.intensity = THREE.MathUtils.lerp(overheadKey.intensity, dimmed ? 0.24 : 0.82, 0.06);
      sconceWashMat.opacity = THREE.MathUtils.lerp(sconceWashMat.opacity, targetWash, 0.06);
      screenBounceLight.intensity = THREE.MathUtils.lerp(screenBounceLight.intensity, targetBounce, 0.06);
      beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, targetBeam, 0.06);
      for (const pl of sconceLights) {
        pl.intensity = THREE.MathUtils.lerp(pl.intensity, targetSconce, 0.06);
      }

      // Soft pulsing glow on selected seats (preserves sculpted leather highlights)
      const pulse = 0.36 + Math.sin(elapsed * 2.6) * 0.1;
      for (const key of stateRef.current.selectedSet) {
        const entry = seatMaterialsRef.current.get(key);
        if (entry) entry.cushion.emissiveIntensity = pulse;
      }

      // Live muted video / cinema reel playback (only when CSS3D YouTube loop is NOT active)
      if (!youtubeUrlRef.current) {
        if (videoEl && videoTex && videoEl.readyState >= 2) {
          if (screenMat.map !== videoTex) screenMat.map = videoTex;
        } else if (elapsed - lastScreenDraw > 0.042) {
          lastScreenDraw = elapsed;
          if (screenMat.map !== screenTex) screenMat.map = screenTex;
          drawScreenFrame(screenCanvasState, elapsed, dimmed, movieTitle, cinemaName);
          screenTex.needsUpdate = true;
        }
      }

      // Camera damping + hard inside-room safety clamp every single frame
      if (isSeatView && activeSeatWorld) {
        const targetDist = 8;
        const lookDirX = Math.sin(lookYaw) * Math.cos(lookPitch);
        const lookDirY = Math.sin(lookPitch);
        const lookDirZ = -Math.cos(lookYaw) * Math.cos(lookPitch);
        camGoalTarget.set(
          activeSeatWorld.x + lookDirX * targetDist,
          activeSeatWorld.y + lookDirY * targetDist,
          activeSeatWorld.z + lookDirZ * targetDist
        );
      }

      camera.position.lerp(camGoalPos, 0.085);
      clampCameraInsideHall(camera.position);
      camCurrentTarget.lerp(camGoalTarget, 0.09);
      camera.lookAt(camCurrentTarget);

      renderer.render(scene, camera);
      if (youtubeUrlRef.current) {
        cssRenderer.render(cssScene, camera);
      }
    };

    animate();

    return () => {
      cancelled = true;
      syncScreenSourceRef.current = () => {};
      screenIframeRef.current = null;
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('message', onYouTubeMessage);
      window.removeEventListener('resize', onResize);

      iframeEl.removeAttribute('src');
      if (cssRenderer.domElement.parentNode === cssHost) {
        cssHost.removeChild(cssRenderer.domElement);
      }
      if (videoEl) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      for (const d of disposables) {
        d?.dispose?.();
      }
      renderer.dispose();
    };
  }, [geometrySpec, cinemaName, movieTitle, posterUrl, screenVideoUrl]);

  const hoveredPrice = useMemo(() => {
    if (!hoveredSeat) return '';
    if (mode === 'preview') {
      const mod =
        Number(hoveredSeat.section_price_modifier_minor ?? 0) +
        Number(hoveredSeat.seat_price_modifier_minor ?? 0);
      if (mod === 0) return 'Base Price';
      const formatted = formatMoneyMinor(mod, currencyCode, currencyExponent);
      return formatted === '—' ? '—' : mod > 0 ? `+${formatted}` : formatted;
    }
    return formatMoneyMinor(hoveredSeat.price_minor, currencyCode, currencyExponent);
  }, [hoveredSeat, mode, currencyCode, currencyExponent]);

  const hoveredStateLabel = hoveredSeat
    ? (() => {
        const vs = getSeatVisualState(hoveredSeat, new Set(selectedIds), mode);
        if (vs === 'selected') return 'Selected';
        if (vs === 'booked') return 'Booked';
        if (vs === 'held_other') return 'Held by another guest';
        if (vs === 'held_me') return 'Held by you';
        if (vs === 'disabled') return 'Unavailable';
        return 'Available';
      })()
    : '';

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-[#090707]">
      {/* CSS3D muted looping YouTube trailer layer BEHIND WebGL (true 3D depth occlusion!) */}
      <div ref={cssHostRef} className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-hidden" />
      {/* Dedicated empty DOM host exclusively owned by Three.js WebGL canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 z-[1] h-full w-full" />

      {hoveredSeat && cameraMode !== 'seatView' && (
        <div
          className="pointer-events-none absolute z-20 min-w-[160px] rounded-[10px] border border-white/15 bg-[#121112]/95 px-3 py-2 text-[12px] shadow-2xl backdrop-blur-md"
          style={{
            left: Math.min(Math.max(tooltipPos.x + 14, 12), Math.max((containerRef.current?.clientWidth || 320) - 180, 12)),
            top: Math.max(tooltipPos.y - 72, 12),
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold text-white">Seat {getSeatLabel(hoveredSeat)}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
              {formatTierName(hoveredSeat.section_tier)}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#bcbcc2]">{hoveredSeat.section_name}</p>
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-1 text-[11px]">
            <span className="text-[#a1a1aa]">{hoveredStateLabel}</span>
            <span className="font-semibold tabular-nums text-white">{hoveredPrice}</span>
          </div>
        </div>
      )}
    </div>
  );
}
