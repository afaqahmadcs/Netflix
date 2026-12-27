import { useEffect, useState } from 'react';

const soundListeners = new Set();
const previewListeners = new Set();

let hasUserGesture = false;
let userMuted = false; // Default ON — unlocks automatically on first user gesture
let activePreviewId = null; // Ensures ONLY ONE video + audio plays globally at any time

try {
  const saved = window.localStorage.getItem('cv_preview_muted');
  if (saved === '1') userMuted = true;
} catch {
  // Ignore storage restrictions
}

function emitSound() {
  const snapshot = {
    hasUserGesture,
    userMuted,
    effectivelyMuted: userMuted || !hasUserGesture,
  };
  for (const fn of soundListeners) fn(snapshot);
}

function emitPreview() {
  for (const fn of previewListeners) fn(activePreviewId);
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    if (!hasUserGesture) {
      hasUserGesture = true;
      emitSound();
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
  window.addEventListener('keydown', unlock, { passive: true, capture: true });
}

export function setGlobalPreviewMuted(nextMuted) {
  userMuted = Boolean(nextMuted);
  hasUserGesture = true;
  try {
    window.localStorage.setItem('cv_preview_muted', userMuted ? '1' : '0');
  } catch {
    // Ignore storage restrictions
  }
  emitSound();
}

export function claimActivePreview(id) {
  if (activePreviewId === id) return;
  activePreviewId = id;
  emitPreview();
}

export function releaseActivePreview(id) {
  if (activePreviewId === id) {
    activePreviewId = null;
    emitPreview();
  }
}

export function useActivePreview() {
  const [currentId, setCurrentId] = useState(activePreviewId);
  useEffect(() => {
    previewListeners.add(setCurrentId);
    return () => previewListeners.delete(setCurrentId);
  }, []);
  return {
    activePreviewId: currentId,
    claimActivePreview,
    releaseActivePreview,
  };
}

export function usePreviewSound() {
  const [state, setState] = useState(() => ({
    hasUserGesture,
    userMuted,
    effectivelyMuted: userMuted || !hasUserGesture,
  }));

  useEffect(() => {
    soundListeners.add(setState);
    return () => soundListeners.delete(setState);
  }, []);

  return {
    isMuted: state.effectivelyMuted,
    userMuted: state.userMuted,
    hasUserGesture: state.hasUserGesture,
    toggleMute: () => setGlobalPreviewMuted(!state.effectivelyMuted),
    setMuted: setGlobalPreviewMuted,
  };
}
