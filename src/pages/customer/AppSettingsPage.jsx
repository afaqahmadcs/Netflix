import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  PlayCircle,
  ShieldCheck,
  Subtitles,
  User,
  Users,
} from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import {
  getActiveProfileObject,
  getViewerPrefs,
  saveViewerPrefs,
  updateProfile,
} from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-[#3b82f6]' : 'bg-[#3f3f46]'
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1'
        )}
      />
    </button>
  );
}

/**
 * Dark mobile-first App Settings page matching the uploaded Mobile reference video (sheet_3 #2-3).
 * Controls real local playback/notification prefs without faking unsupported HDR/offline download sliders.
 */
export default function AppSettingsPage() {
  const navigate = useNavigate();
  const { user, showToast } = useEngagement();
  const userId = user?.id || '';

  const [activeProfile, setActiveProfile] = useState(() => getActiveProfileObject(userId));
  const [prefs, setPrefs] = useState(() => getViewerPrefs());

  useEffect(() => {
    setActiveProfile(getActiveProfileObject(userId));
    const sync = () => setActiveProfile(getActiveProfileObject(userId));
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  const toggleProfileField = (field, label) => {
    if (!activeProfile) {
      showToast('Create a profile first to save playback preferences.');
      return;
    }
    const nextVal = !(activeProfile[field] !== false && activeProfile[field] !== undefined ? activeProfile[field] : false);
    const current = field === 'autoplayPreviews' ? activeProfile.autoplayPreviews !== false : Boolean(activeProfile[field]);
    updateProfile(activeProfile.id, { [field]: !current }, userId);
    setActiveProfile(getActiveProfileObject(userId));
    showToast(`${label} ${!current ? 'enabled' : 'disabled'}.`);
    void nextVal;
  };

  const togglePref = (key, label) => {
    const next = saveViewerPrefs({ [key]: !prefs[key] });
    setPrefs(next);
    showToast(`${label} ${next[key] ? 'enabled' : 'disabled'}.`);
  };

  return (
    <div className="min-h-screen bg-[#0c0c0e] pb-16 text-white">
      <header className="sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-white/[0.08] bg-[#0c0c0e]/95 px-4 backdrop-blur-md">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10"
        >
          <ArrowLeft size={21} />
        </button>
        <h1 className="text-[19px] font-bold tracking-tight">App Settings</h1>
      </header>

      <main className="mx-auto max-w-[640px] space-y-6 px-4 py-5">
        {/* Video Playback */}
        <section className="space-y-2">
          <h2 className="px-1 text-[13px] font-bold uppercase tracking-wider text-[#a1a1aa]">
            Video Playback
          </h2>
          <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl bg-[#18181b]">
            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="flex items-center gap-3.5">
                <PlayCircle size={20} className="shrink-0 text-[#d4d4d8]" />
                <div>
                  <p className="text-[15px] font-semibold">Autoplay Previews</p>
                  <p className="text-[12.5px] text-[#9ca3af]">
                    Play muted trailer previews while browsing
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={activeProfile ? activeProfile.autoplayPreviews !== false : true}
                onChange={() => toggleProfileField('autoplayPreviews', 'Autoplay previews')}
                label="Autoplay trailer previews"
              />
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="flex items-center gap-3.5">
                <Subtitles size={20} className="shrink-0 text-[#d4d4d8]" />
                <div>
                  <p className="text-[15px] font-semibold">Prefer Subtitles</p>
                  <p className="text-[12.5px] text-[#9ca3af]">
                    Enable captions preference on your active profile
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={Boolean(activeProfile?.subtitles)}
                onChange={() => toggleProfileField('subtitles', 'Subtitles preference')}
                label="Prefer subtitles"
              />
            </div>
          </div>
        </section>

        {/* Notifications */}
        <section className="space-y-2">
          <h2 className="px-1 text-[13px] font-bold uppercase tracking-wider text-[#a1a1aa]">
            Notifications
          </h2>
          <div className="overflow-hidden rounded-xl bg-[#18181b]">
            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="flex items-center gap-3.5">
                <Bell size={20} className="shrink-0 text-[#d4d4d8]" />
                <div>
                  <p className="text-[15px] font-semibold">Allow Notifications</p>
                  <p className="text-[12.5px] text-[#9ca3af]">
                    Updates about new trailers &amp; catalog drops
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={prefs.emailNotifications}
                onChange={() => togglePref('emailNotifications', 'Notifications')}
                label="Allow notifications"
              />
            </div>
          </div>
        </section>

        {/* Account & Profiles */}
        <section className="space-y-2">
          <h2 className="px-1 text-[13px] font-bold uppercase tracking-wider text-[#a1a1aa]">
            Account &amp; Profiles
          </h2>
          <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl bg-[#18181b]">
            <Link
              to={ROUTES.PROFILES}
              className="flex items-center justify-between px-4 py-4 transition-colors hover:bg-white/[0.05]"
            >
              <span className="flex items-center gap-3.5 text-[15px] font-semibold">
                <Users size={20} className="text-[#d4d4d8]" />
                Manage Profiles
              </span>
              <ChevronRight size={18} className="text-[#71717a]" />
            </Link>
            <Link
              to={ROUTES.ACCOUNT}
              className="flex items-center justify-between px-4 py-4 transition-colors hover:bg-white/[0.05]"
            >
              <span className="flex items-center gap-3.5 text-[15px] font-semibold">
                <User size={20} className="text-[#d4d4d8]" />
                Account
              </span>
              <ExternalLink size={16} className="text-[#71717a]" />
            </Link>
          </div>
        </section>

        {/* Support & Info */}
        <section className="space-y-2">
          <h2 className="px-1 text-[13px] font-bold uppercase tracking-wider text-[#a1a1aa]">
            About &amp; Legal
          </h2>
          <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl bg-[#18181b]">
            <Link
              to={ROUTES.HELP}
              className="flex items-center justify-between px-4 py-4 transition-colors hover:bg-white/[0.05]"
            >
              <span className="flex items-center gap-3.5 text-[15px] font-semibold">
                <HelpCircle size={20} className="text-[#d4d4d8]" />
                Help Center
              </span>
              <ChevronRight size={18} className="text-[#71717a]" />
            </Link>
            <div className="flex items-center justify-between gap-4 px-4 py-4 text-[13.5px] text-[#a1a1aa]">
              <span className="flex items-center gap-3.5">
                <ShieldCheck size={20} className="shrink-0 text-emerald-400" />
                Trailer Discovery Showcase (YouTube Embeds Only)
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
