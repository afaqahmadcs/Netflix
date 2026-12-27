import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, Loader2, Lock, Pencil, Plus, Shield, X } from 'lucide-react';
import { Logo } from '../../components/common';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import { supabase } from '../../lib/supabaseClient';
import {
  AVATAR_PRESETS,
  MATURITY_LEVELS,
  createProfile,
  getProfiles,
  setSelectedProfile,
  updateProfile,
} from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

export default function ProfileSelectionPage() {
  const { authReady, isAuthenticated, user, showToast } = useEngagement();
  const navigate = useNavigate();
  const userId = user?.id || '';

  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [manageMode, setManageMode] = useState(false);

  // Fullscreen PIN Lock state (4 separate digit boxes)
  const [pinTarget, setPinTarget] = useState(null);
  const [pinDigits, setPinDigits] = useState(['', '', '', '']);
  const [pinError, setPinError] = useState('');
  const boxRefs = useRef([]);

  // Forgot PIN verification flow (real Supabase password check)
  const [forgotStep, setForgotStep] = useState(null); // null | 'verify' | 'reset'
  const [acctPassword, setAcctPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);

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

  useEffect(() => {
    if (pinTarget && !forgotStep) {
      window.setTimeout(() => boxRefs.current[0]?.focus(), 40);
    }
  }, [pinTarget, forgotStep]);

  if (!authReady) return <div className="fixed inset-0 bg-black" />;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace />;

  const anyLocked = profiles.some((p) => p.locked && p.pin);
  const isEmpty = profiles.length === 0;

  const closePinOverlay = () => {
    setPinTarget(null);
    setPinDigits(['', '', '', '']);
    setPinError('');
    setForgotStep(null);
    setAcctPassword('');
    setNewPin('');
    setForgotError('');
  };

  const evaluatePin = (nextDigits) => {
    const code = nextDigits.join('');
    if (code.length < 4 || !pinTarget) return;
    if (code === pinTarget.pin) {
      setSelectedProfile(pinTarget.id, userId);
      closePinOverlay();
      navigate(ROUTES.HOME, { replace: true });
    } else {
      setPinError('Incorrect PIN. Please try again.');
      window.setTimeout(() => {
        setPinDigits(['', '', '', '']);
        boxRefs.current[0]?.focus();
      }, 220);
    }
  };

  const handleDigitChange = (index, rawVal) => {
    const cleaned = rawVal.replace(/\D/g, '');
    if (pinError) setPinError('');

    // Handle paste of 4 digits
    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 4).split('');
      const next = ['', '', '', ''].map((_, i) => sliced[i] || '');
      setPinDigits(next);
      const focusIdx = Math.min(3, sliced.length - 1);
      boxRefs.current[focusIdx]?.focus();
      evaluatePin(next);
      return;
    }

    const next = [...pinDigits];
    next[index] = cleaned;
    setPinDigits(next);

    if (cleaned && index < 3) {
      boxRefs.current[index + 1]?.focus();
    }
    evaluatePin(next);
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      boxRefs.current[index - 1]?.focus();
    } else if (e.key === 'Escape') {
      closePinOverlay();
    }
  };

  const handleVerifyAccountPassword = async (e) => {
    e.preventDefault();
    setForgotError('');
    if (!supabase || !user?.email) {
      setForgotError('Unable to verify account right now.');
      return;
    }
    if (!acctPassword) {
      setForgotError('Please enter your account password.');
      return;
    }
    setForgotBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: acctPassword,
    });
    setForgotBusy(false);
    if (error) {
      setForgotError('Incorrect account password. Please try again.');
      return;
    }
    setAcctPassword('');
    setForgotStep('reset');
  };

  const handleSaveNewPin = (e) => {
    e.preventDefault();
    setForgotError('');
    const digits = newPin.replace(/\D/g, '').slice(0, 4);
    if (digits.length !== 4) {
      setForgotError('Please enter a new 4-digit PIN.');
      return;
    }
    const updated = updateProfile(pinTarget.id, { locked: true, pin: digits }, userId);
    setProfiles(updated);
    setSelectedProfile(pinTarget.id, userId);
    closePinOverlay();
    showToast('Profile PIN updated and unlocked.');
    navigate(ROUTES.HOME, { replace: true });
  };

  const handleRemoveLock = () => {
    const updated = updateProfile(pinTarget.id, { locked: false, pin: '' }, userId);
    setProfiles(updated);
    setSelectedProfile(pinTarget.id, userId);
    closePinOverlay();
    showToast('Profile Lock removed.');
    navigate(ROUTES.HOME, { replace: true });
  };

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
      setPinDigits(['', '', '', '']);
      setPinError('');
      setForgotStep(null);
      return;
    }
    setSelectedProfile(profile.id, userId);
    navigate(ROUTES.HOME, { replace: true });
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

        <div className="mx-auto mt-10 flex w-full max-w-[360px] flex-wrap items-start justify-center gap-x-5 gap-y-6 sm:max-w-5xl sm:gap-8">
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleCardClick(profile)}
              className="group flex w-[100px] shrink-0 flex-col items-center gap-3 outline-none sm:w-[136px]"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-[12px] shadow-[0_14px_34px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-[1.04] group-focus-visible:ring-4 group-focus-visible:ring-white">
                <ProfileAvatar
                  presetId={profile.avatarPreset}
                  name={profile.name}
                  className="h-full w-full rounded-[12px] text-[42px] sm:text-[50px]"
                />

                {manageMode && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/52 transition-colors group-hover:bg-black/40">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/85 bg-black/35 text-white">
                      <Pencil size={20} strokeWidth={2.2} />
                    </span>
                  </div>
                )}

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

          {profiles.length < 5 && (
            <button
              key="add-profile"
              type="button"
              onClick={openCreateModal}
              className="group flex w-[100px] shrink-0 flex-col items-center gap-3 outline-none sm:w-[136px]"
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

      {/* FULLSCREEN PIN LOCK SCREEN (matches uploaded Screenshot 1 exactly!) */}
      {pinTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enter profile PIN"
          className="fixed inset-0 z-[85] flex flex-col items-center justify-center px-6 text-center text-white"
          style={{
            background:
              'radial-gradient(ellipse 90% 65% at 50% 0%, rgba(78, 16, 22, 0.72) 0%, rgba(30, 8, 11, 0.94) 55%, #0c0405 100%)',
          }}
        >
          {/* Top-right circular X close button */}
          <button
            type="button"
            onClick={closePinOverlay}
            aria-label="Close PIN screen"
            className="absolute right-6 top-6 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/35 bg-white/[0.05] text-white transition-colors hover:border-white hover:bg-white/15"
          >
            <X size={21} />
          </button>

          {!forgotStep && (
            <div className="flex flex-col items-center">
              <p className="text-[14px] font-medium text-white/80">
                Profile Lock is currently on.
              </p>
              <h2 className="mt-2.5 text-[28px] font-bold tracking-tight text-white sm:text-[38px]">
                Enter your pin to access this profile.
              </h2>

              {/* 4 Tall Rounded Digit Boxes */}
              <div className="mt-8 flex items-center justify-center gap-3.5 sm:gap-4">
                {pinDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      boxRefs.current[idx] = el;
                    }}
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    aria-label={`PIN digit ${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    className={cn(
                      'h-[84px] w-[64px] rounded-[12px] border bg-black/30 text-center text-[32px] font-bold text-white transition-all focus:outline-none sm:h-[96px] sm:w-[74px]',
                      pinError
                        ? 'border-[#ff4d4f] ring-1 ring-[#ff4d4f]'
                        : 'border-white/25 focus:border-white focus:ring-2 focus:ring-white/80'
                    )}
                  />
                ))}
              </div>

              <div className="mt-5 h-6">
                {pinError && (
                  <p role="alert" className="text-[14px] font-medium text-[#ff6b6b]">
                    {pinError}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setForgotError('');
                  setAcctPassword('');
                  setForgotStep('verify');
                }}
                className="mt-14 text-[16px] font-semibold text-white/95 transition-colors hover:text-white hover:underline"
              >
                Forgot Pin?
              </button>
            </div>
          )}

          {/* Forgot PIN Step 1: Verify real Supabase Account Password */}
          {forgotStep === 'verify' && (
            <form
              onSubmit={handleVerifyAccountPassword}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/55 p-7 text-left shadow-2xl backdrop-blur-md"
            >
              <p className="text-[12px] font-semibold uppercase tracking-widest text-[#e50914]">
                Verify Identity
              </p>
              <h2 className="mt-1 text-[22px] font-bold">Reset PIN for {pinTarget.name}</h2>
              <p className="mt-1.5 text-[13.5px] text-white/70">
                Enter your account password for <strong className="text-white">{user?.email}</strong> to reset or remove this profile lock.
              </p>
              <input
                type="password"
                autoFocus
                value={acctPassword}
                onChange={(e) => setAcctPassword(e.target.value)}
                placeholder="Account password"
                className="mt-5 w-full rounded-lg border border-white/30 bg-black/45 px-4 py-3 text-[15px] text-white placeholder:text-white/50 focus:border-white focus:outline-none"
              />
              {forgotError && <p className="mt-2.5 text-[13px] text-[#ff6b6b]">{forgotError}</p>}
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setForgotStep(null)}
                  className="flex-1 rounded-lg border border-white/25 py-2.5 text-[14px] font-semibold text-white hover:bg-white/10"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#E50914] py-2.5 text-[14px] font-semibold text-white hover:bg-[#f6121d] disabled:opacity-60"
                >
                  {forgotBusy && <Loader2 size={15} className="animate-spin" />}
                  Verify
                </button>
              </div>
            </form>
          )}

          {/* Forgot PIN Step 2: Set New PIN or Remove Lock */}
          {forgotStep === 'reset' && (
            <form
              onSubmit={handleSaveNewPin}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/55 p-7 text-left shadow-2xl backdrop-blur-md"
            >
              <p className="text-[12px] font-semibold uppercase tracking-widest text-emerald-400">
                Identity Verified
              </p>
              <h2 className="mt-1 text-[22px] font-bold">Choose a new PIN</h2>
              <p className="mt-1.5 text-[13.5px] text-white/70">
                Set a new 4-digit PIN for <strong>{pinTarget.name}</strong>, or remove the lock completely.
              </p>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="mt-5 w-full rounded-lg border border-white/30 bg-black/45 px-4 py-3 text-center text-[24px] tracking-[0.5em] text-white focus:border-white focus:outline-none"
              />
              {forgotError && <p className="mt-2.5 text-[13px] text-[#ff6b6b]">{forgotError}</p>}
              <button
                type="submit"
                className="mt-5 w-full rounded-lg bg-[#E50914] py-2.5 text-[14.5px] font-semibold text-white hover:bg-[#f6121d]"
              >
                Save New PIN &amp; Enter
              </button>
              <button
                type="button"
                onClick={handleRemoveLock}
                className="mt-2.5 w-full rounded-lg border border-white/25 py-2.5 text-[14px] font-semibold text-white hover:bg-white/10"
              >
                Turn Off Profile Lock
              </button>
            </form>
          )}
        </div>
      )}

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
    </main>
  );
}
