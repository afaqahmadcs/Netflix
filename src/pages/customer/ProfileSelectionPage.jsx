import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import { getProfiles, setSelectedProfile } from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';

export default function ProfileSelectionPage() {
  const { authReady, isAuthenticated } = useEngagement();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState(() => getProfiles());
  const [pinTarget, setPinTarget] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    const sync = () => setProfiles(getProfiles());
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, []);

  if (!authReady) return <div className="fixed inset-0 bg-black" />;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace />;

  const enterProfile = (profile) => {
    if (profile.locked && profile.pin) {
      setPinTarget(profile);
      setPinInput('');
      setPinError('');
      return;
    }
    setSelectedProfile(profile.id);
    navigate(ROUTES.HOME, { replace: true });
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (!pinTarget) return;
    if (pinInput === pinTarget.pin) {
      setSelectedProfile(pinTarget.id);
      setPinTarget(null);
      navigate(ROUTES.HOME, { replace: true });
    } else {
      setPinError('Incorrect PIN. Please try again.');
      setPinInput('');
    }
  };

  return (
    <main className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#141414] px-6 py-10">
      <section className="w-full max-w-4xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          Who&apos;s watching?
        </h1>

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
              <span className="flex items-center gap-1.5 text-sm font-medium group-hover:text-white sm:text-base">
                <span className="truncate">{profile.name}</span>
              </span>
              {profile.locked && (
                <Lock size={14} className="-mt-1 text-[#808080] group-hover:text-white" />
              )}
            </button>
          ))}
        </div>

        <div className="mt-12">
          <Link
            to={`${ROUTES.ACCOUNT}?tab=profiles`}
            className="inline-block border border-[#808080] px-7 py-2 text-[14px] font-medium tracking-[0.12em] text-[#808080] uppercase transition-colors hover:border-white hover:text-white"
          >
            Manage Profiles
          </Link>
        </div>
      </section>

      {pinTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Enter profile PIN"
        >
          <form
            onSubmit={handlePinSubmit}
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
