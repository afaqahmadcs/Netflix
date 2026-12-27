import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, Lock, Pencil, Plus, Shield, X } from 'lucide-react';
import { Logo } from '../../components/common';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import {
  AVATAR_PRESETS,
  MATURITY_LEVELS,
  createProfile,
  getProfiles,
  setSelectedProfile,
} from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

export default function ProfileSelectionPage() {
  const { authReady, isAuthenticated, user, showToast } = useEngagement();
  const navigate = useNavigate();
  const userId = user?.id || '';

  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [manageMode, setManageMode] = useState(false);

  // PIN unlock modal
  const [pinTarget, setPinTarget] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Create Profile modal
  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState({
    name: '',
    avatarPreset: AVATAR_PRESETS[0].id,
    isKids: false,
    maturity: '18+',
    locked: false,
    pin: '',
  });
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    setProfiles(getProfiles(userId));
    const sync = () => setProfiles(getProfiles(userId));
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  if (!authReady) return <div className="fixed inset-0 bg-black" />;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace />;

  const anyLocked = profiles.some((p) => p.locked && p.pin);
  const isEmpty = profiles.length === 0;

  const openCreateModal = () => {
    setDraft({
      name: '',
      avatarPreset: AVATAR_PRESETS[profiles.length % AVATAR_PRESETS.length].id,
      isKids: false,
      maturity: '18+',
      locked: false,
      pin: '',
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    setCreateError('');
    const trimmed = draft.name.trim();
    if (!trimmed) {
      setCreateError('Please enter a profile name.');
      return;
    }
    if (draft.locked && draft.pin.replace(/\D/g, '').length !== 4) {
      setCreateError('Please enter a 4-digit PIN to lock this profile.');
      return;
    }
    const next = createProfile(draft, userId);
    setProfiles(next);
    setCreateOpen(false);
    showToast(`Profile "${trimmed}" created.`);
  };

  const handleCardClick = (profile) => {
    if (manageMode) {
      navigate(`/profiles/${profile.id}/manage`);
      return;
    }
    if (profile.locked && profile.pin) {
      setPinTarget(profile);
      setPinInput('');
      setPinError('');
      return;
    }
    setSelectedProfile(profile.id, userId);
    navigate(ROUTES.HOME, { replace: true });
  };

  const handlePinChange = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setPinInput(digits);
    if (pinError) setPinError('');

    if (pinTarget && digits.length === 4) {
      if (digits === pinTarget.pin) {
        setSelectedProfile(pinTarget.id, userId);
        setPinTarget(null);
        navigate(ROUTES.HOME, { replace: true });
      } else {
        setPinError('Incorrect PIN. Please try again.');
        window.setTimeout(() => setPinInput(''), 180);
      }
    }
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (!pinTarget) return;
    if (pinInput === pinTarget.pin) {
      setSelectedProfile(pinTarget.id, userId);
      setPinTarget(null);
      navigate(ROUTES.HOME, { replace: true });
    } else {
      setPinError('Incorrect PIN. Please try again.');
      setPinInput('');
    }
  };

  return (
    <main
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto text-white"
      style={{
        background:
          'radial-gradient(ellipse 85% 60% at 50% 0%, rgba(120, 14, 24, 0.72) 0%, rgba(56, 8, 14, 0.6) 40%, rgba(14, 5, 7, 0.96) 76%, #050203 100%)',
      }}
    >
      {/* Top-Left Brand Header */}
      <header className="flex w-full items-center justify-between px-6 py-6 sm:px-10">
        <Logo to={ROUTES.HOME} size="md" />
      </header>

      {/* Center Stage */}
      <section className="flex flex-1 flex-col items-center justify-center px-6 pb-16 pt-2 text-center">
        {/* Shield + Profile Lock status indicator (matches screenshots 1 & 2) */}
        {anyLocked && (
          <div className="mb-8 flex flex-col items-center gap-2.5">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-fuchsia-500 via-pink-600 to-rose-700 shadow-[0_0_28px_rgba(236,72,153,0.45)] ring-2 ring-pink-300/50">
              <Shield size={24} className="text-white" strokeWidth={2.2} />
            </span>
            <p className="text-[14.5px] font-medium text-white/95">
              Profile Lock is currently on.
            </p>
          </div>
        )}

        <h1 className="text-[30px] font-bold tracking-tight text-white sm:text-[42px]">
          {isEmpty ? 'Create your first profile' : "Who's watching?"}
        </h1>
        {isEmpty && (
          <p className="mx-auto mt-2.5 max-w-md text-[14.5px] text-white/70">
            Create your own profile with a custom avatar, Kids mode, and optional 4-digit PIN lock.
          </p>
        )}

        {/* Profile Tiles Row */}
        <div className="mt-10 flex max-w-5xl flex-wrap items-start justify-center gap-6 sm:gap-8">
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleCardClick(profile)}
              className="group flex w-28 flex-col items-center gap-3.5 outline-none sm:w-[136px]"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-[12px] shadow-[0_14px_34px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-[1.04] group-focus-visible:ring-4 group-focus-visible:ring-white">
                <ProfileAvatar
                  presetId={profile.avatarPreset}
                  name={profile.name}
                  className="h-full w-full rounded-[12px] text-[42px] sm:text-[50px]"
                />

                {/* Manage mode dim + centered pencil overlay (matches screenshot 2) */}
                {manageMode && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/52 transition-colors group-hover:bg-black/40">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/85 bg-black/35 text-white">
                      <Pencil size={20} strokeWidth={2.2} />
                    </span>
                  </div>
                )}

                {/* Bottom-left subtle Lock badge (matches screenshot 1) */}
                {!manageMode && profile.locked && profile.pin && (
                  <span
                    aria-label="Profile locked"
                    className="absolute bottom-2.5 left-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-[2px]"
                  >
                    <Lock size={14} strokeWidth={2.4} />
                  </span>
                )}
              </div>

              <span className="w-full truncate text-[15px] font-medium text-[#d4d4d8] transition-colors group-hover:text-white sm:text-[16px]">
                {profile.name}
              </span>
            </button>
          ))}

          {/* Add Profile Tile (only while < 5 profiles) */}
          {profiles.length < 5 && (
            <button
              key="add-profile"
              type="button"
              onClick={openCreateModal}
              className="group flex w-28 flex-col items-center gap-3.5 outline-none sm:w-[136px]"
            >
              <span className="flex aspect-square w-full items-center justify-center rounded-[12px] border-2 border-dashed border-white/30 bg-white/[0.04] text-white/70 transition-all duration-200 group-hover:scale-[1.04] group-hover:border-white group-hover:bg-white/10 group-hover:text-white">
                <Plus size={44} strokeWidth={1.8} />
              </span>
              <span className="text-[15px] font-medium text-[#d4d4d8] group-hover:text-white sm:text-[16px]">
                Add Profile
              </span>
            </button>
          )}
        </div>

        {/* Bottom Pill Button: Manage Profiles / Done (matches screenshots 1 & 2) */}
        {!isEmpty && (
          <div className="mt-14">
            {manageMode ? (
              <button
                type="button"
                onClick={() => setManageMode(false)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-2.5 text-[15px] font-semibold text-[#141414] shadow-lg ring-2 ring-white/40 ring-offset-2 ring-offset-[#1a0508] transition-transform hover:scale-[1.03]"
              >
                <Check size={17} strokeWidth={2.6} />
                Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setManageMode(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.08] px-7 py-2.5 text-[15px] font-medium text-white backdrop-blur-sm transition-all hover:border-white/55 hover:bg-white/[0.15]"
              >
                <Pencil size={15} strokeWidth={2.2} />
                Manage Profiles
              </button>
            )}
          </div>
        )}
      </section>

      {/* Create Profile Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Create profile"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-white/15 bg-[#1b1b1d] p-6 text-left text-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Close create profile dialog"
              className="absolute right-3 top-3 rounded-full p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>

            <h2 className="text-[22px] font-bold">Add Profile</h2>
            <p className="mt-1 text-[13px] text-[#a1a1aa]">
              Create a profile with your avatar and optional 4-digit PIN lock.
            </p>

            <div className="mt-5 flex items-center gap-4">
              <ProfileAvatar
                presetId={draft.avatarPreset}
                name={draft.name || 'New Profile'}
                className="h-16 w-16 rounded-xl text-[24px]"
              />
              <div className="flex flex-wrap gap-2">
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        avatarPreset: preset.id,
                        isKids: preset.id === 'kids' ? true : d.isKids,
                        maturity: preset.id === 'kids' ? '7+' : d.maturity,
                      }))
                    }
                    className={cn(
                      'rounded-lg p-0.5 transition-all',
                      draft.avatarPreset === preset.id
                        ? 'ring-2 ring-white'
                        : 'opacity-65 hover:opacity-100'
                    )}
                    title={preset.label}
                  >
                    <ProfileAvatar presetId={preset.id} name={preset.label} className="h-9 w-9 rounded-[6px] text-[12px]" />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#d4d4d8]">
                  Profile name
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={24}
                  value={draft.name}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="Enter your name"
                  className="w-full rounded-lg border border-white/20 bg-[#111] px-3.5 py-2.5 text-[14px] text-white placeholder:text-[#71717a] focus:border-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2.5 text-[13.5px] text-[#e5e5e7]">
                  <input
                    type="checkbox"
                    checked={draft.isKids}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        isKids: e.target.checked,
                        maturity: e.target.checked ? '7+' : d.maturity,
                      }))
                    }
                    className="h-4 w-4 rounded accent-[#e50914]"
                  />
                  Kids profile (7+)
                </label>

                <select
                  disabled={draft.isKids}
                  value={draft.isKids ? '7+' : draft.maturity}
                  onChange={(e) => setDraft((d) => ({ ...d, maturity: e.target.value }))}
                  className="rounded-lg border border-white/20 bg-[#111] px-2.5 py-1.5 text-[13px] text-white disabled:opacity-50"
                >
                  {MATURITY_LEVELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3.5">
                <label className="flex items-center justify-between gap-3 text-[13.5px] font-medium">
                  <span className="flex items-center gap-2">
                    <Lock size={14} className="text-[#e50914]" />
                    Lock this profile with 4-digit PIN
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.locked}
                    onChange={(e) => setDraft((d) => ({ ...d, locked: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[#e50914]"
                  />
                </label>
                {draft.locked && (
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={draft.pin}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    placeholder="Enter 4-digit PIN"
                    className="mt-3 w-full rounded-lg border border-white/20 bg-[#111] px-3.5 py-2 text-center text-[18px] tracking-[0.45em] text-white placeholder:text-[13px] placeholder:tracking-normal focus:border-white focus:outline-none"
                  />
                )}
              </div>

              {createError && <p className="text-[13px] text-[#f87171]">{createError}</p>}
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-white/20 px-4 py-2 text-[14px] font-medium text-[#e5e5e7] hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
              >
                Create Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PIN Unlock Modal */}
      {pinTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Enter profile PIN"
          onClick={() => setPinTarget(null)}
        >
          <form
            onSubmit={handlePinSubmit}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-2xl border border-white/15 bg-[#1b1b1d] p-6 text-center text-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPinTarget(null)}
              aria-label="Close PIN dialog"
              className="absolute right-3 top-3 rounded-full p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
            <span className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
              <Lock size={20} />
            </span>
            <p className="text-[12px] uppercase tracking-widest text-[#a1a1aa]">Profile Lock</p>
            <h2 className="mt-1 text-[20px] font-bold">Enter PIN for {pinTarget.name}</h2>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={4}
              value={pinInput}
              onChange={(e) => handlePinChange(e.target.value)}
              placeholder="••••"
              className="mt-5 w-44 rounded-lg border border-white/25 bg-[#111] px-4 py-3 text-center text-2xl tracking-[0.45em] text-white focus:border-white focus:outline-none"
            />
            <p className="mt-2.5 text-[12px] text-[#a1a1aa]">
              Automatically unlocks when you enter the correct 4-digit PIN.
            </p>
            {pinError && <p className="mt-3 text-[13px] text-[#f87171]">{pinError}</p>}
            <button
              type="submit"
              className="mt-5 w-full rounded-lg bg-[#e50914] py-2.5 text-[14px] font-semibold text-white hover:bg-[#c11119]"
            >
              Unlock Profile
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
