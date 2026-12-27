import { supabase } from '../lib/supabaseClient';

const PROFILE_KEY = 'netflix:selected-profile';
const PROFILES_LIST_PREFIX = 'netflix:viewer-profiles';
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

export const DEFAULT_VIEWER_PREFS = {
  profileTransferEnabled: false,
  featureTestingEnabled: true,
  emailNotifications: true,
  interfaceLanguage: 'English',
};

function profilesKey(userId) {
  return userId ? `${PROFILES_LIST_PREFIX}:${userId}` : `${PROFILES_LIST_PREFIX}:guest`;
}

function selectedKey(userId) {
  return userId ? `${PROFILE_KEY}:${userId}` : PROFILE_KEY;
}

function notifyUpdated() {
  try {
    window.dispatchEvent(new CustomEvent('netflix:profiles-updated'));
  } catch {
    // Ignore non-browser environments
  }
}

async function pushProfilesToSupabase(safeProfiles) {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data?.session?.user) return;
    await supabase.auth.updateUser({
      data: { viewer_profiles: safeProfiles },
    });
  } catch {
    // Keep local cache working cleanly even if offline or rate-limited
  }
}

/**
 * Hydrates local cache from Supabase Auth user_metadata on login / new device.
 * If this account already has local profiles created before cloud sync, migrates them up once.
 */
export function syncProfilesFromUser(user) {
  if (!user?.id) return [];
  const cloud = user.user_metadata?.viewer_profiles;

  if (Array.isArray(cloud)) {
    const safeCloud = cloud.slice(0, 5);
    try {
      window.localStorage.setItem(profilesKey(user.id), JSON.stringify(safeCloud));
    } catch {
      // Ignore storage quota errors
    }
    notifyUpdated();
    return safeCloud;
  }

  // Account has no cloud profiles yet — migrate any existing local profiles up to Supabase
  const local = getProfiles(user.id);
  if (local.length > 0) {
    pushProfilesToSupabase(local);
  }
  return local;
}

export function getSelectedProfile(userId) {
  try {
    return window.sessionStorage.getItem(selectedKey(userId)) || window.sessionStorage.getItem(PROFILE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSelectedProfile(profileId, userId) {
  try {
    window.sessionStorage.setItem(PROFILE_KEY, profileId);
    if (userId) {
      window.sessionStorage.setItem(selectedKey(userId), profileId);
    }
    notifyUpdated();
  } catch {
    // Continue safely without persisted profile state.
  }
}

export function clearSelectedProfile(userId) {
  try {
    window.sessionStorage.removeItem(PROFILE_KEY);
    if (userId) {
      window.sessionStorage.removeItem(selectedKey(userId));
    }
    notifyUpdated();
  } catch {
    // Continue even if sessionStorage is unavailable.
  }
}

export function hasSelectedProfile(userId) {
  const id = getSelectedProfile(userId);
  if (!id) return false;
  if (!userId) return true;
  const list = getProfiles(userId);
  return list.some((p) => p.id === id);
}

/**
 * Returns ONLY profiles created by this user (empty array on first login).
 */
export function getProfiles(userId) {
  try {
    const raw = window.localStorage.getItem(profilesKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 5);
  } catch {
    return [];
  }
}

export function saveProfiles(profiles, userId) {
  const safe = Array.isArray(profiles) ? profiles.slice(0, 5) : [];
  try {
    window.localStorage.setItem(profilesKey(userId), JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors cleanly.
  }
  notifyUpdated();
  if (userId) {
    pushProfilesToSupabase(safe);
  }
  return safe;
}

export function createProfile(profileData, userId) {
  const current = getProfiles(userId);
  if (current.length >= 5) return current;
  const pinDigits = String(profileData.pin || '').replace(/\D/g, '').slice(0, 4);
  const locked = Boolean(profileData.locked && pinDigits.length === 4);
  const entry = {
    id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: String(profileData.name || '').trim().slice(0, 24) || `Profile ${current.length + 1}`,
    avatarPreset: profileData.avatarPreset || AVATAR_PRESETS[current.length % AVATAR_PRESETS.length].id,
    isKids: Boolean(profileData.isKids),
    maturity: profileData.isKids ? '7+' : (profileData.maturity || '18+'),
    language: profileData.language || 'English',
    autoplayNext: profileData.autoplayNext !== false,
    autoplayPreviews: profileData.autoplayPreviews !== false,
    subtitles: Boolean(profileData.subtitles),
    locked,
    pin: locked ? pinDigits : '',
  };
  return saveProfiles([...current, entry], userId);
}

export function updateProfile(profileId, patch, userId) {
  const current = getProfiles(userId);
  const next = current.map((p) => (p.id === profileId ? { ...p, ...patch } : p));
  return saveProfiles(next, userId);
}

export function getActiveProfileObject(userId) {
  const profiles = getProfiles(userId);
  if (profiles.length === 0) return null;
  const id = getSelectedProfile(userId);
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
