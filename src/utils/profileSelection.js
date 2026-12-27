const PROFILE_KEY = 'netflix:selected-profile';
const PROFILES_LIST_KEY = 'netflix:viewer-profiles';
const PREFS_KEY = 'netflix:viewer-prefs';

export const MATURITY_LEVELS = [
  { id: '7+', label: '7+', desc: 'All ages & family-friendly titles' },
  { id: '13+', label: '13+', desc: 'Teens & general audiences' },
  { id: '16+', label: '16+', desc: 'Mature themes & intense action' },
  { id: '18+', label: '18+', desc: 'Adults — unrestricted catalog' },
];

export const LANGUAGES = ['English', 'Urdu', 'Hindi', 'Korean', 'Japanese', 'Turkish', 'Spanish'];

export const AVATAR_PRESETS = [
  { id: 'smile-blue', label: 'Classic Blue', bg: 'linear-gradient(135deg, #2563eb 0%, #60a5fa 100%)', kind: 'smile' },
  { id: 'smile-red', label: 'Crimson', bg: 'linear-gradient(135deg, #b91c1c 0%, #ef4444 100%)', kind: 'smile' },
  { id: 'zainab', label: 'Portrait A', image: '/assets/avatars/zainab-raza.jpg', kind: 'image' },
  { id: 'tariq', label: 'Portrait B', image: '/assets/avatars/tariq-mahmood.jpg', kind: 'image' },
  { id: 'kids', label: 'Kids', bg: 'linear-gradient(135deg, #f43f5e 0%, #f59e0b 38%, #22c55e 70%, #3b82f6 100%)', kind: 'kids' },
];

export const DEFAULT_PROFILES = [
  {
    id: 'profile-1',
    name: 'Viewer 1',
    avatarPreset: 'smile-blue',
    isKids: false,
    maturity: '18+',
    language: 'English',
    autoplayNext: true,
    autoplayPreviews: true,
    subtitles: true,
    locked: false,
    pin: '',
  },
  {
    id: 'profile-2',
    name: 'Viewer 2',
    avatarPreset: 'zainab',
    isKids: false,
    maturity: '16+',
    language: 'English',
    autoplayNext: true,
    autoplayPreviews: true,
    subtitles: false,
    locked: false,
    pin: '',
  },
  {
    id: 'profile-3',
    name: 'Viewer 3',
    avatarPreset: 'smile-red',
    isKids: false,
    maturity: '18+',
    language: 'English',
    autoplayNext: true,
    autoplayPreviews: true,
    subtitles: false,
    locked: false,
    pin: '',
  },
  {
    id: 'profile-4',
    name: 'Viewer 4',
    avatarPreset: 'tariq',
    isKids: false,
    maturity: '16+',
    language: 'Urdu',
    autoplayNext: true,
    autoplayPreviews: false,
    subtitles: true,
    locked: false,
    pin: '',
  },
  {
    id: 'profile-kids',
    name: 'Kids',
    avatarPreset: 'kids',
    isKids: true,
    maturity: '7+',
    language: 'English',
    autoplayNext: true,
    autoplayPreviews: true,
    subtitles: false,
    locked: false,
    pin: '',
  },
];

export const DEFAULT_VIEWER_PREFS = {
  profileTransferEnabled: false,
  featureTestingEnabled: true,
  emailNotifications: true,
  interfaceLanguage: 'English',
};

export function getSelectedProfile() {
  try {
    return window.sessionStorage.getItem(PROFILE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSelectedProfile(profileId) {
  try {
    window.sessionStorage.setItem(PROFILE_KEY, profileId);
    window.dispatchEvent(new CustomEvent('netflix:profiles-updated'));
  } catch {
    // The app can continue without persisted profile state.
  }
}

export function clearSelectedProfile() {
  try {
    window.sessionStorage.removeItem(PROFILE_KEY);
    window.dispatchEvent(new CustomEvent('netflix:profiles-updated'));
  } catch {
    // The app can continue even if sessionStorage is unavailable.
  }
}

export function hasSelectedProfile() {
  return Boolean(getSelectedProfile());
}

export function getProfiles() {
  try {
    const raw = window.localStorage.getItem(PROFILES_LIST_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PROFILES;
    return parsed.slice(0, 5);
  } catch {
    return DEFAULT_PROFILES;
  }
}

export function saveProfiles(profiles) {
  const safe = Array.isArray(profiles) && profiles.length > 0 ? profiles.slice(0, 5) : DEFAULT_PROFILES;
  try {
    window.localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(safe));
    window.dispatchEvent(new CustomEvent('netflix:profiles-updated'));
  } catch {
    // Ignore storage quota errors cleanly.
  }
  return safe;
}

export function updateProfile(profileId, patch) {
  const current = getProfiles();
  const next = current.map((p) => (p.id === profileId ? { ...p, ...patch } : p));
  return saveProfiles(next);
}

export function getActiveProfileObject() {
  const id = getSelectedProfile();
  const profiles = getProfiles();
  return profiles.find((p) => p.id === id) || profiles[0];
}

export function getAvatarPreset(presetId) {
  return AVATAR_PRESETS.find((a) => a.id === presetId) || AVATAR_PRESETS[0];
}

export function getViewerPrefs() {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_VIEWER_PREFS;
    return { ...DEFAULT_VIEWER_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VIEWER_PREFS;
  }
}

export function saveViewerPrefs(patch) {
  const next = { ...getViewerPrefs(), ...patch };
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
  return next;
}
