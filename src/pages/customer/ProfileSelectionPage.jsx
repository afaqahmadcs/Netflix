import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Lock, Plus, X } from 'lucide-react';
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
  const [pinTarget, setPinTarget] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Create Profile modal state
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

  const enterProfile = (profile) => {
    if (profile.locked && profile.pin) {
      setPinTarget(profile);
      setPinInput('');
      setPinError('');
      return;
    }
    setSelectedProfile(profile.id, userId);
    navigate(ROUTES.HOME, { replace: true });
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

  const isEmpty = profiles.length === 0;

  return (
    <main className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#141414] px-6 py-10 overflow-y-auto">
      <section className="w-full max-w-4xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          {isEmpty ? 'Create your first profile' : "Who's watching?"}
        </h1>
        {isEmpty && (
          <p className="mx-auto mt-3 max-w-md text-[14.5px] text-[#a1a1aa]">
            Set up your own profile name, avatar, Kids mode, or add a 4-digit PIN lock before you start browsing.
          </p>
        )}

        <div className="mt-10 flex flex-wrap justify-center gap-6 sm:gap-8">
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              onClick={() => enterProfile(profile)}
              className="group flex w-28 flex-col items-center gap-3 text-[#808080] outline-none sm:w-32"
            >
              <ProfileAvatar
                presetId={profile.avatarPreset}
                name={profile.name}
                className="aspect-square h-auto w-full rounded-md text-[32px] transition-all group-hover:ring-4 group-hover:ring-white sm:text-[38px]"
              />
              <span className="flex w-full items-center justify-center gap-1.5 text-sm font-medium group-hover:text-white sm:text-base">
                <span className="truncate">{profile.name}</span>
              </span>
              {profile.locked && (
                <span className="-mt-1 inline-flex items-center gap-1 text-[11px] text-[#a1a1aa] group-hover:text-white">
                  <Lock size={12} /> Locked
                </span>
              )}
            </button>
          ))}

          {profiles.length < 5 && (
            <button
              key="add-profile"
              type="button"
              onClick={openCreateModal}
              className="group flex w-28 flex-col items-center gap-3 text-[#808080] outline-none sm:w-32"
            >
              <span className="flex aspect-square w-full items-center justify-center rounded-md border-2 border-dashed border-[#52525b] bg-white/[0.03] text-[#a1a1aa] transition-all group-hover:border-white group-hover:bg-white/10 group-hover:text-white">
                <Plus size={44} strokeWidth={1.8} />
              </span>
              <span className="text-sm font-medium group-hover:text-white sm:text-base">
                Add Profile
              </span>
            </button>
          )}
        </div>

        {!isEmpty && (
          <div className="mt-12">
            <Link
              to={`${ROUTES.ACCOUNT}?tab=profiles`}
              className="inline-block border border-[#808080] px-7 py-2 text-[14px] font-medium tracking-[0.12em] text-[#808080] uppercase transition-colors hover:border-white hover:text-white"
            >
              Manage Profiles
            </Link>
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
            className="relative w-full max-w-md rounded-xl border border-white/15 bg-[#1b1b1d] p-6 text-left text-white shadow-2xl"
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
              Create a profile with your preferred avatar and optional PIN lock.
            </p>

            {/* Avatar selector */}
            <div className="mt-5 flex items-center gap-4">
              <ProfileAvatar
                presetId={draft.avatarPreset}
                name={draft.name || 'New Profile'}
                className="h-16 w-16 rounded-lg text-[22px]"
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
                      'rounded-md p-0.5 transition-all',
                      draft.avatarPreset === preset.id
                        ? 'ring-2 ring-white'
                        : 'opacity-65 hover:opacity-100'
                    )}
                    title={preset.label}
                  >
                    <ProfileAvatar presetId={preset.id} name={preset.label} className="h-9 w-9 rounded-[5px] text-[12px]" />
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
                  placeholder="e.g. Afaq"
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

              {/* Optional 4-digit PIN Lock */}
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3.5">
                <label className="flex items-center justify-between gap-3 text-[13.5px] font-medium">
                  <span className="flex items-center gap-2">
                    <Lock size={14} className="text-[#e50914]" />
                    Lock this profile with 4-digit PIN
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.locked}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, locked: e.target.checked }))
                    }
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
            className="relative w-full max-w-sm rounded-xl border border-white/15 bg-[#1b1b1d] p-6 text-center text-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPinTarget(null)}
              aria-label="Close PIN dialog"
              className="absolute right-3 top-3 rounded-full p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
            <p className="text-[12px] uppercase tracking-widest text-[#a1a1aa]">Profile Lock</p>
            <h2 className="mt-1 text-[20px] font-bold">Enter PIN for {pinTarget.name}</h2>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="mt-5 w-40 rounded-lg border border-white/25 bg-[#111] px-4 py-3 text-center text-2xl tracking-[0.45em] text-white focus:border-white focus:outline-none"
            />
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
