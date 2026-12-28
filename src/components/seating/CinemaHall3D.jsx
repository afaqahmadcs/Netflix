import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  computeHallGeometry,
  formatTierName,
  getSeatKey,
  getSeatLabel,
  getSeatVisualState,
  seatCanBeSelected,
} from '../../utils/seating';
import { formatMoneyMinor } from '../../utils/formatters';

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

function createCinemaScreenCanvas(movieTitle, cinemaName) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx, movieTitle, cinemaName };
}

function drawScreenFrame(screenState, t, lightsDimmed, movieTitle, cinemaName) {
  const { ctx, canvas } = screenState;
  const w = canvas.width;
  const h = canvas.height;

  if (!lightsDimmed) {
    // Warm architectural idle screen glow (matches cinema ticketing.mp4 at 00:21)
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#f3dec4');
    bg.addColorStop(0.55, '#c7ab90');
    bg.addColorStop(1, '#5a4437');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft sconce scallops on upper screen edge
    for (let i = 0; i < 4; i += 1) {
      const sx = w * (0.2 + i * 0.2);
      const g = ctx.createRadialGradient(sx, 0, 8, sx, 60, 210);
      g.addColorStop(0, 'rgba(255, 240, 215, 0.45)');
      g.addColorStop(1, 'rgba(255, 210, 160, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(30, 18, 12, 0.52)';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((cinemaName || 'CINEMA SCREEN').toUpperCase(), w / 2, h / 2 - 10);
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(30, 18, 12, 0.38)';
    ctx.fillText('Dim house lights to preview screening ambiance', w / 2, h / 2 + 24);
    return;
  }

  // Animated cinematic screening ambiance (matches cinema ticketing.mp4 at 00:04 / 00:22)
  const shiftX = Math.sin(t * 0.45) * 140;
  const shiftY = Math.cos(t * 0.33) * 60;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0a0d16');
  bg.addColorStop(0.5, '#19141d');
  bg.addColorStop(1, '#100c0d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow1 = ctx.createRadialGradient(w * 0.38 + shiftX, h * 0.46 + shiftY, 20, w * 0.38 + shiftX, h * 0.46 + shiftY, 440);
  glow1.addColorStop(0, 'rgba(255, 196, 130, 0.65)');
  glow1.addColorStop(0.45, 'rgba(229, 9, 20, 0.25)');
  glow1.addColorStop(1, 'rgba(10, 10, 16, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(w * 0.68 - shiftX * 0.6, h * 0.42 - shiftY, 20, w * 0.68 - shiftX * 0.6, h * 0.42 - shiftY, 390);
  glow2.addColorStop(0, 'rgba(160, 205, 255, 0.42)');
  glow2.addColorStop(0.5, 'rgba(55, 90, 150, 0.22)');
  glow2.addColorStop(1, 'rgba(10, 10, 16, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  // Subtle anamorphic letterbox bars
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  // Crisp subtle title projection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleText = (movieTitle || cinemaName || 'NETFLIX CINEMA').toUpperCase();
  ctx.fillText(titleText.length > 28 ? `${titleText.slice(0, 28)}…` : titleText, w / 2, h / 2 - 12);

  ctx.fillStyle = 'rgba(255, 224, 178, 0.72)';
  ctx.font = '600 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('VIEW FROM YOUR SEAT · DRAG TO LOOK AROUND', w / 2, h / 2 + 34);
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
  selectedIds = [],
  focusedSeatKey = null,
  cameraMode = 'overview', // 'overview' | 'focus' | 'seatView'
  lightsDimmed = false,
  mode = 'showtime',
  currencyCode = 'PKR',
  currencyExponent = 0,
  onToggleSeat,
  onWebGLUnavailable,
}) {
  const containerRef = useRef(null);
  const canvasHostRef = useRef(null);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const geometrySpec = useMemo(() => computeHallGeometry(seats, hall), [seats, hall]);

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
  });
  useEffect(() => {
    stateRef.current = {
      selectedSet: new Set(selectedIds),
      focusedSeatKey,
      cameraMode,
      lightsDimmed,
      mode,
      onToggleSeat,
    };
  }, [selectedIds, focusedSeatKey, cameraMode, lightsDimmed, mode, onToggleSeat]);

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
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onWebGLUnavailableRef.current?.();
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090707);
    scene.fog = new THREE.FogExp2(0x090707, 0.022);

    const camera = new THREE.PerspectiveCamera(
      52,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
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

    // Overview framing: angled front-top looking across the terraced plush seats (cinema ticketing.mp4 00:00)
    const overviewPos = new THREE.Vector3(0, ceilingHeight * 0.72 + 1.8, screenZ + 0.5);
    const overviewTarget = new THREE.Vector3(
      0,
      (geo.rowCount - 1) * stepRiseY * 0.35 + 0.4,
      frontRowZ + (geo.rowCount - 1) * rowSpacingZ * 0.52
    );

    const camGoalPos = overviewPos.clone();
    const camGoalTarget = overviewTarget.clone();
    const camCurrentTarget = overviewTarget.clone();
    camera.position.copy(overviewPos);
    camera.lookAt(overviewTarget);

    // Interactive camera controls state
    let dragActive = false;
    let pointerDownPos = { x: 0, y: 0 };
    let pointerMoved = 0;
    let overviewYaw = 0;
    let overviewPitch = 0;
    let overviewZoom = 1;
    let lookYaw = 0;
    let lookPitch = 0;
    let activeSeatWorld = null;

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

    // Side acoustic walls, rear wall, ceiling
    const roomLength = backWallZ - screenZ + 2;
    const roomCenterZ = (backWallZ + screenZ) / 2;

    const leftWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.35, ceilingHeight + 1.5, roomLength)),
      wallMat
    );
    leftWall.position.set(-hallHalfWidth, ceilingHeight / 2 - 0.3, roomCenterZ);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.35, ceilingHeight + 1.5, roomLength)),
      wallMat
    );
    rightWall.position.set(hallHalfWidth, ceilingHeight / 2 - 0.3, roomCenterZ);
    scene.add(rightWall);

    const frontWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(hallHalfWidth * 2 + 0.8, ceilingHeight + 1.5, 0.35)),
      track(new THREE.MeshStandardMaterial({ color: 0x0e0b0b, roughness: 0.92 }))
    );
    frontWall.position.set(0, ceilingHeight / 2 - 0.3, screenZ - 0.4);
    scene.add(frontWall);

    const backWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(hallHalfWidth * 2 + 0.8, ceilingHeight + 1.5, 0.35)),
      wallMat
    );
    backWall.position.set(0, ceilingHeight / 2 - 0.3, backWallZ);
    scene.add(backWall);

    const ceiling = new THREE.Mesh(
      track(new THREE.BoxGeometry(hallHalfWidth * 2 + 0.8, 0.35, roomLength)),
      track(new THREE.MeshStandardMaterial({ color: 0x0d0b0b, roughness: 0.95 }))
    );
    ceiling.position.set(0, ceilingHeight + 0.4, roomCenterZ);
    scene.add(ceiling);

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

    // Optional real movie poster texture when showing a live movie screening
    if (posterUrl && /^https?:\/\//i.test(posterUrl)) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        posterUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          track(tex);
          screenCanvasState.posterTex = tex;
        },
        undefined,
        () => {}
      );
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

    // Compute camera goal from mode + seat key
    const applyCameraGoal = (nextMode, seatKey) => {
      const posEntry = geo.positions.find((p) => p.key === seatKey);

      if (nextMode === 'seatView' && posEntry) {
        activeSeatWorld = new THREE.Vector3(posEntry.x, posEntry.y + 1.24, posEntry.z + 0.18);
        lookYaw = 0;
        lookPitch = -0.02;
        camGoalPos.copy(activeSeatWorld);
        camGoalTarget.set(posEntry.x * 0.2, screenY - 0.15, screenZ);
      } else if (nextMode === 'focus' && posEntry) {
        activeSeatWorld = null;
        const sideSign = posEntry.x >= 0 ? -1 : 1;
        camGoalPos.set(
          posEntry.x + sideSign * 2.55,
          posEntry.y + 1.65,
          posEntry.z - 2.35
        );
        camGoalTarget.set(posEntry.x, posEntry.y + 0.65, posEntry.z + 0.1);
      } else {
        activeSeatWorld = null;
        const radius = Math.hypot(overviewPos.x, overviewPos.z - overviewTarget.z) * overviewZoom;
        const baseAngle = Math.PI; // screen side looking back toward seats
        camGoalPos.set(
          overviewTarget.x + Math.sin(baseAngle + overviewYaw) * radius,
          THREE.MathUtils.clamp(overviewPos.y + overviewPitch * 5.5, 4.2, ceilingHeight + 2.8),
          overviewTarget.z + Math.cos(baseAngle + overviewYaw) * radius
        );
        camGoalTarget.copy(overviewTarget);
      }
    };

    triggerCameraGoalRef.current = applyCameraGoal;
    applyCameraGoal(stateRef.current.cameraMode, stateRef.current.focusedSeatKey);

    // Raycaster & pointer interaction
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

    const onPointerDown = (e) => {
      dragActive = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      pointerMoved = 0;
    };

    const onPointerMove = (e) => {
      if (dragActive) {
        const dx = e.clientX - pointerDownPos.x;
        const dy = e.clientY - pointerDownPos.y;
        pointerMoved += Math.abs(dx) + Math.abs(dy);
        pointerDownPos = { x: e.clientX, y: e.clientY };

        if (stateRef.current.cameraMode === 'seatView' && activeSeatWorld) {
          lookYaw = THREE.MathUtils.clamp(lookYaw - dx * 0.0052, -Math.PI * 0.92, Math.PI * 0.92);
          lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0038, -0.58, 0.55);
        } else {
          overviewYaw = THREE.MathUtils.clamp(overviewYaw - dx * 0.0045, -0.82, 0.82);
          overviewPitch = THREE.MathUtils.clamp(overviewPitch + dy * 0.004, -0.45, 0.45);
          if (stateRef.current.cameraMode === 'overview') {
            applyCameraGoal('overview', null);
          }
        }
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
      if (!dragActive) return;
      dragActive = false;
      renderer.domElement.style.cursor = 'grab';

      // Click/tap threshold: ignore real drag gestures
      if (pointerMoved < 7 && stateRef.current.cameraMode !== 'seatView') {
        const key = pickSeat(e.clientX, e.clientY);
        if (key) {
          const seat = seatMetaRef.current.get(key);
          if (seat && seatCanBeSelected(seat, stateRef.current.mode)) {
            stateRef.current.onToggleSeat?.(seat, key);
          }
        }
      }
    };

    const onWheel = (e) => {
      if (stateRef.current.cameraMode === 'seatView') return;
      e.preventDefault();
      overviewZoom = THREE.MathUtils.clamp(overviewZoom + e.deltaY * 0.0008, 0.62, 1.38);
      if (stateRef.current.cameraMode === 'overview') {
        applyCameraGoal('overview', null);
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    // Animation loop (using performance.now() — no deprecated THREE.Clock!)
    let rafId = 0;
    let lastScreenDraw = -1;
    const startMs = performance.now();

    // Render frame 0 immediately so the canvas is never pitch black on initial mount
    camera.position.copy(camGoalPos);
    camera.lookAt(camGoalTarget);
    renderer.render(scene, camera);

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const elapsed = (performance.now() - startMs) / 1000;
      const dimmed = stateRef.current.lightsDimmed;
      const isSeatView = stateRef.current.cameraMode === 'seatView';

      // Smoothly widen FOV slightly in Seat View so full cinema screen fits comfortably
      const targetFov = isSeatView ? 64 : 52;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.08);
        camera.updateProjectionMatrix();
      }

      // Smoothly dim / brighten house lights (signature transition from cinema ticketing.mp4)
      const targetAmbient = dimmed ? 0.14 : 0.44;
      const targetSconce = dimmed ? 0.45 : 1.55;
      const targetWash = dimmed ? 0.24 : 0.78;
      const targetBounce = dimmed ? 2.85 : 1.55;

      ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, targetAmbient, 0.06);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, dimmed ? 0.18 : 0.5, 0.06);
      overheadKey.intensity = THREE.MathUtils.lerp(overheadKey.intensity, dimmed ? 0.22 : 0.8, 0.06);
      sconceWashMat.opacity = THREE.MathUtils.lerp(sconceWashMat.opacity, targetWash, 0.06);
      screenBounceLight.intensity = THREE.MathUtils.lerp(screenBounceLight.intensity, targetBounce, 0.06);
      for (const pl of sconceLights) {
        pl.intensity = THREE.MathUtils.lerp(pl.intensity, targetSconce, 0.06);
      }

      // Soft pulsing glow on selected seats (preserves sculpted leather highlights)
      const pulse = 0.36 + Math.sin(elapsed * 2.6) * 0.1;
      for (const key of stateRef.current.selectedSet) {
        const entry = seatMaterialsRef.current.get(key);
        if (entry) entry.cushion.emissiveIntensity = pulse;
      }

      // Animate screen glow canvas ~12 fps (lightweight, silky smooth)
      if (elapsed - lastScreenDraw > 0.08) {
        lastScreenDraw = elapsed;
        if (dimmed && screenCanvasState.posterTex) {
          screenMat.map = screenCanvasState.posterTex;
        } else {
          screenMat.map = screenTex;
          drawScreenFrame(screenCanvasState, elapsed, dimmed, movieTitle, cinemaName);
          screenTex.needsUpdate = true;
        }
      }

      // Camera damping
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

      camera.position.lerp(camGoalPos, 0.075);
      camCurrentTarget.lerp(camGoalTarget, 0.085);
      camera.lookAt(camCurrentTarget);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      for (const d of disposables) {
        d?.dispose?.();
      }
      renderer.dispose();
    };
  }, [geometrySpec, cinemaName, movieTitle, posterUrl]);

  const hoveredPrice = useMemo(() => {
    if (!hoveredSeat) return '';
    if (mode === 'preview') {
      const mod = Number(hoveredSeat.section_price_modifier_minor ?? 0);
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
      {/* Dedicated empty DOM host exclusively owned by Three.js WebGL canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 h-full w-full" />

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
