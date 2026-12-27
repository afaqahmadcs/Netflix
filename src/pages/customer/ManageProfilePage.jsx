import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  Languages,
  Lock,
  PlayCircle,
  ShieldAlert,
  Subtitles,
  Trash2,
  X,
} from 'lucide-react';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import {
  AVATAR_PRESETS,
  LANGUAGES,
  MATURITY_LEVELS,
  clearSelectedProfile,
  getProfiles,
  getSelectedProfile,
  saveProfiles,
  updateProfile,
} from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

function PrefRow({ icon: Icon, title, subtitle, value, onClick, leading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#fafafa]"
    >
      <div className="flex min-w-0 items-center gap-4">
        {leading || (Icon && <Icon size={21} className="shrink-0 text-[#262626]" strokeWidth={1.85} />)}
        <div className="min-w-0">
          <div className="truncate text-[15.5px] font-bold text-[#141414]">{title}</div>
          {subtitle && <div className="mt-0.5 text-[13.5px] text-[#6b7280]">{subtitle}</div>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        {value && <span className="text-[13px] font-medium text-[#52525b]">{value}</span>}
        <ChevronRight size={18} className="text-[#52525b]" />
      </div>
    </button>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-6 text-[#141414] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-black/10 pb-3">
          <h2 className="text-[18px] font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-[#555] hover:bg-black/5 hover:text-black"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function ManageProfilePage() {
  const { profileId } = useParams();
  const navigate = useNavigate();
  const { authReady, isAuthenticated, user, showToast } = useEngagement();
  const userId = user?.id || '';

  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [modal, setModal] = useState(null); // 'info' | 'lock' | 'language' | 'parental' | 'subtitles' | 'playback' | 'delete'

  const profile = profiles.find((p) => p.id === profileId) || null;

  const [draftName, setDraftName] = useState('');
  const [draftAvatar, setDraftAvatar] = useState(AVATAR_PRESETS[0].id);
  const [draftKids, setDraftKids] = useState(false);
  const [draftLock, setDraftLock] = useState(false);
  const [draftPin, setDraftPin] = useState('');
  const [draftLang, setDraftLang] = useState('English');
  const [draftMaturity, setDraftMaturity] = useState('18+');
  const [draftSubtitles, setDraftSubtitles] = useState(false);
  const [draftSubSize, setDraftSubSize] = useState('medium');
  const [draftAutoplay, setDraftAutoplay] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setProfiles(getProfiles(userId));
    const sync = () => setProfiles(getProfiles(userId));
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  if (!authReady) return <div className="min-h-screen bg-[#f5f5f5]" />;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace />;
  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f5f5] px-4 text-center text-[#141414]">
        <p className="text-[16px] font-semibold">Profile not found.</p>
        <Link
          to={ROUTES.PROFILES}
          className="mt-4 rounded-lg bg-[#e50914] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#c11119]"
        >
          Back to Profiles
        </Link>
      </div>
    );
  }

  const openModal = (type) => {
    setErrorMsg('');
    setDraftName(profile.name);
    setDraftAvatar(profile.avatarPreset);
    setDraftKids(Boolean(profile.isKids));
    setDraftLock(Boolean(profile.locked && profile.pin));
    setDraftPin(profile.pin || '');
    setDraftLang(profile.language || 'English');
    setDraftMaturity(profile.maturity || '18+');
    setDraftSubtitles(Boolean(profile.subtitles));
    setDraftSubSize(profile.subtitleSize || 'medium');
    setDraftAutoplay(profile.autoplayPreviews !== false);
    setModal(type);
  };

  const applyPatch = (patch, toastText = 'Profile updated.') => {
    const updated = updateProfile(profile.id, patch, userId);
    setProfiles(updated);
    setModal(null);
    showToast(toastText);
  };

  const handleSaveInfo = (e) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a profile name.');
      return;
    }
    applyPatch({
      name: trimmed.slice(0, 24),
      avatarPreset: draftAvatar,
      isKids: draftKids,
      maturity: draftKids ? '7+' : profile.maturity,
    });
  };

  const handleSaveLock = (e) => {
    e.preventDefault();
    const digits = draftPin.replace(/\D/g, '').slice(0, 4);
    if (draftLock && digits.length !== 4) {
      setErrorMsg('Enter a 4-digit PIN to enable Profile Lock.');
      return;
    }
    applyPatch(
      { locked: draftLock, pin: draftLock ? digits : '' },
      draftLock ? 'Profile Lock enabled.' : 'Profile Lock turned off.'
    );
  };

  const handleDelete = () => {
    const next = profiles.filter((p) => p.id !== profile.id);
    saveProfiles(next, userId);
    if (getSelectedProfile(userId) === profile.id) {
      clearSelectedProfile(userId);
    }
    showToast('Profile deleted.');
    navigate(ROUTES.PROFILES, { replace: true });
  };

  const isLocked = Boolean(profile.locked && profile.pin);

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#141414]">
      {/* Sticky White Top Bar (matches Screenshot 3) */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto grid h-[64px] max-w-[920px] grid-cols-[44px_1fr_44px] items-center px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(ROUTES.PROFILES)}
            aria-label="Back to profiles"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#141414] transition-colors hover:bg-black/5"
          >
            <ArrowLeft size={21} />
          </button>
          <h1 className="truncate text-center text-[18px] font-bold tracking-tight sm:text-[21px]">
            Manage profile and preferences
          </h1>
          <span />
        </div>
      </header>

      <main className="mx-auto max-w-[700px] space-y-6 px-4 py-8 sm:px-6">
        {/* Profile Identity & Profile Lock Card */}
        <div className="divide-y divide-black/10 overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
          <PrefRow
            leading={
              <ProfileAvatar
                presetId={profile.avatarPreset}
                name={profile.name}
                className="h-11 w-11 rounded-[8px] text-[18px]"
              />
            }
            title={profile.name}
            subtitle="Edit personal and profile info"
            onClick={() => openModal('info')}
          />
          <PrefRow
            icon={Lock}
            title="Profile Lock"
            subtitle={isLocked ? 'On' : 'Off'}
            onClick={() => openModal('lock')}
          />
        </div>

        {/* Preferences Section */}
        <div>
          <h2 className="mb-3 px-1 text-[16px] font-semibold text-[#262626]">Preferences</h2>
          <div className="divide-y divide-black/10 overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
            <PrefRow
              icon={Languages}
              title="Languages"
              subtitle="Set languages for display and audio"
              value={profile.language}
              onClick={() => openModal('language')}
            />
            <PrefRow
              icon={ShieldAlert}
              title="Adjust Parental Controls"
              subtitle="Edit maturity rating and title restrictions"
              value={profile.isKids ? '7+ Kids' : profile.maturity}
              onClick={() => openModal('parental')}
            />
            <PrefRow
              icon={Subtitles}
              title="Subtitle appearance"
              subtitle="Customize the way subtitles appear"
              value={profile.subtitles ? 'On' : 'Off'}
              onClick={() => openModal('subtitles')}
            />
            <PrefRow
              icon={PlayCircle}
              title="Playback settings"
              subtitle="Control trailer autoplay previews while browsing"
              value={profile.autoplayPreviews !== false ? 'On' : 'Off'}
              onClick={() => openModal('playback')}
            />
          </div>
        </div>

        {/* Delete Profile Button */}
        <div className="overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
          <button
            type="button"
            onClick={() => openModal('delete')}
            className="flex w-full items-center justify-center gap-2 px-5 py-4 text-[14.5px] font-semibold text-[#c11119] transition-colors hover:bg-[#fff1f2]"
          >
            <Trash2 size={17} />
            Delete Profile
          </button>
        </div>
      </main>

      {/* Modals */}
      {modal === 'info' && (
        <Modal title="Edit profile info" onClose={() => setModal(null)}>
          <form onSubmit={handleSaveInfo} className="space-y-4">
            <div className="flex items-center gap-4">
              <ProfileAvatar
                presetId={draftAvatar}
                name={draftName}
                className="h-14 w-14 rounded-xl text-[22px]"
              />
              <div className="flex flex-wrap gap-2">
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setDraftAvatar(preset.id);
                      if (preset.id === 'kids') setDraftKids(true);
                    }}
                    className={cn(
                      'rounded-lg p-0.5',
                      draftAvatar === preset.id ? 'ring-2 ring-[#e50914]' : 'opacity-70 hover:opacity-100'
                    )}
                    title={preset.label}
                  >
                    <ProfileAvatar presetId={preset.id} name={preset.label} className="h-9 w-9 rounded-md text-[12px]" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Profile name</label>
              <input
                type="text"
                maxLength={24}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full rounded-lg border border-black/20 px-3.5 py-2.5 text-[14px]"
              />
            </div>
            <label className="flex items-center justify-between rounded-lg border border-black/10 bg-[#fafafa] px-3.5 py-3 text-[14px]">
              <span>Kids profile (7+ titles)</span>
              <input
                type="checkbox"
                checked={draftKids}
                onChange={(e) => setDraftKids(e.target.checked)}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            {errorMsg && <p className="text-[13px] text-[#b91c1c]">{errorMsg}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]">Save</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'lock' && (
        <Modal title="Profile Lock" onClose={() => setModal(null)}>
          <form onSubmit={handleSaveLock} className="space-y-4">
            <label className="flex items-center justify-between rounded-lg border border-black/10 bg-[#fafafa] px-4 py-3 text-[14px] font-medium">
              <span>Require a 4-digit PIN to access this profile</span>
              <input
                type="checkbox"
                checked={draftLock}
                onChange={(e) => setDraftLock(e.target.checked)}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            {draftLock && (
              <div>
                <label className="mb-1 block text-[13px] font-semibold">4-digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={draftPin}
                  onChange={(e) => setDraftPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full rounded-lg border border-black/20 px-4 py-2.5 text-center text-[22px] tracking-[0.5em]"
                />
              </div>
            )}
            {errorMsg && <p className="text-[13px] text-[#b91c1c]">{errorMsg}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]">Save Lock</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'language' && (
        <Modal title="Languages" onClose={() => setModal(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setDraftLang(lang)}
                  className={cn(
                    'rounded-lg border px-3 py-2.5 text-[14px] font-medium transition-colors',
                    draftLang === lang
                      ? 'border-[#e50914] bg-[#fff1f2] text-[#b91c1c]'
                      : 'border-black/15 hover:bg-black/5'
                  )}
                >
                  {lang}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button
                type="button"
                onClick={() => applyPatch({ language: draftLang }, 'Language updated.')}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
              >
                Save
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'parental' && (
        <Modal title="Adjust Parental Controls" onClose={() => setModal(null)}>
          <div className="space-y-2.5">
            {MATURITY_LEVELS.map((level) => (
              <button
                key={level.id}
                type="button"
                disabled={profile.isKids && level.id !== '7+'}
                onClick={() => setDraftMaturity(level.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors disabled:opacity-45',
                  draftMaturity === level.id
                    ? 'border-[#e50914] bg-[#fff1f2]'
                    : 'border-black/15 hover:bg-black/5'
                )}
              >
                <span>
                  <span className="block text-[14.5px] font-bold">{level.label}</span>
                  <span className="text-[12.5px] text-[#555]">{level.desc}</span>
                </span>
              </button>
            ))}
            <div className="flex justify-end gap-2 pt-3">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button
                type="button"
                onClick={() => applyPatch({ maturity: profile.isKids ? '7+' : draftMaturity }, 'Maturity rating updated.')}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
              >
                Save
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'subtitles' && (
        <Modal title="Subtitle appearance" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <label className="flex items-center justify-between rounded-lg border border-black/10 bg-[#fafafa] px-4 py-3 text-[14px] font-medium">
              <span>Prefer subtitles on trailers</span>
              <input
                type="checkbox"
                checked={draftSubtitles}
                onChange={(e) => setDraftSubtitles(e.target.checked)}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            <div className="flex gap-2">
              {['small', 'medium', 'large'].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setDraftSubSize(size)}
                  className={cn(
                    'flex-1 rounded-lg border py-2 text-[13.5px] font-semibold capitalize',
                    draftSubSize === size ? 'border-[#e50914] bg-[#fff1f2] text-[#b91c1c]' : 'border-black/15'
                  )}
                >
                  {size}
                </button>
              ))}
            </div>
            <div className="flex h-20 items-center justify-center rounded-lg bg-[#141414] px-4 text-white">
              <span
                className={cn(
                  'rounded bg-black/70 px-2.5 py-1 font-medium',
                  draftSubSize === 'small' && 'text-[12px]',
                  draftSubSize === 'medium' && 'text-[15px]',
                  draftSubSize === 'large' && 'text-[19px]'
                )}
              >
                Subtitle preview looks like this
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button
                type="button"
                onClick={() => applyPatch({ subtitles: draftSubtitles, subtitleSize: draftSubSize }, 'Subtitle preferences saved.')}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
              >
                Save
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'playback' && (
        <Modal title="Playback settings" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-3 rounded-lg border border-black/10 bg-[#fafafa] px-4 py-3 text-[14px]">
              <span>Autoplay trailer previews while browsing</span>
              <input
                type="checkbox"
                checked={draftAutoplay}
                onChange={(e) => setDraftAutoplay(e.target.checked)}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
              <button
                type="button"
                onClick={() => applyPatch({ autoplayPreviews: draftAutoplay }, 'Playback settings saved.')}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
              >
                Save
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'delete' && (
        <Modal title="Delete Profile?" onClose={() => setModal(null)}>
          <p className="text-[14px] text-[#4b5563]">
            Are you sure you want to permanently remove <strong>{profile.name}</strong> and its preferences from this browser?
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setModal(null)} className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5">Cancel</button>
            <button type="button" onClick={handleDelete} className="rounded-lg bg-[#c11119] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#991b1b]">Delete</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
