import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Download,
  FlaskConical,
  Globe,
  HelpCircle,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MonitorSmartphone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Logo } from '../../components/common';
import PlanComparisonPanel, {
  MEMBERSHIP_PLANS,
  getSavedPreviewPlanId,
  savePreviewPlanId,
} from '../../components/customer/PlanComparisonPanel';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import { supabase } from '../../lib/supabaseClient';
import { ROUTES } from '../../routes/routePaths';
import {
  AVATAR_PRESETS,
  LANGUAGES,
  MATURITY_LEVELS,
  clearSelectedProfile,
  createProfile,
  getActiveProfileObject,
  getProfiles,
  getViewerPrefs,
  saveProfiles,
  saveViewerPrefs,
  setSelectedProfile,
  updateProfile,
} from '../../utils/profileSelection';
import { cn } from '../../utils/formatters';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'membership', label: 'Membership', icon: CreditCard },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'devices', label: 'Devices', icon: MonitorSmartphone },
  { id: 'profiles', label: 'Profiles', icon: Smile },
];

function formatMemberSince(iso) {
  if (!iso) return 'Member';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Member';
  return `Member since ${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
}

function detectDeviceSummary() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let os = 'Web Device';
  if (/Windows/i.test(ua)) os = 'Windows PC';
  else if (/Macintosh|Mac OS/i.test(ua)) os = 'Mac';
  else if (/Android/i.test(ua)) os = 'Android Device';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iPhone / iPad';
  else if (/Linux/i.test(ua)) os = 'Linux PC';

  let browser = 'Web Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { os, browser };
}

function LightModal({ title, onClose, wide = false, children }) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={cn(
          'relative max-h-[90vh] w-full overflow-y-auto rounded-xl border border-black/10 bg-white p-6 text-[#141414] shadow-2xl',
          wide ? 'max-w-3xl' : 'max-w-lg'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-black/10 pb-3">
          <h2 className="text-[19px] font-bold tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-[#555] transition-colors hover:bg-black/5 hover:text-black"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function MenuRow({ icon: Icon, title, subtitle, badge, onClick, danger = false, rightSlot }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f5f5f5]',
        danger && 'justify-center font-semibold text-[#c11119] hover:bg-[#fff1f2]'
      )}
    >
      {danger ? (
        <span className="text-[14.5px]">{title}</span>
      ) : (
        <>
          <div className="flex min-w-0 items-center gap-3.5">
            {Icon && <Icon size={20} className="shrink-0 text-[#2b2b2b]" strokeWidth={1.9} />}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold text-[#141414]">{title}</span>
                {badge}
              </div>
              {subtitle && <div className="mt-0.5 text-[13px] text-[#5c5c5c]">{subtitle}</div>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {rightSlot}
            <ChevronRight size={18} className="text-[#4a4a4a]" />
          </div>
        </>
      )}
    </button>
  );
}

function PillBadge({ tone = 'blue', children }) {
  const styles = {
    blue: 'bg-[#dbeafe] text-[#1d4ed8]',
    green: 'bg-[#dcfce7] text-[#15803d]',
    amber: 'bg-[#fef3c7] text-[#b45309]',
    red: 'bg-[#fee2e2] text-[#b91c1c]',
  };
  return (
    <span className={cn('rounded px-2 py-0.5 text-[11px] font-bold', styles[tone] || styles.blue)}>
      {children}
    </span>
  );
}

export default function AccountPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { authReady, isAuthenticated, user, watchlistIds, likedIds, showToast, signOut } =
    useEngagement();

  const initialTab = TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'overview';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [menuOpen, setMenuOpen] = useState(false);

  const userId = user?.id || '';
  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [activeProfile, setActiveProfile] = useState(() => getActiveProfileObject(userId));
  const [prefs, setPrefs] = useState(() => getViewerPrefs());
  const [previewPlanId, setPreviewPlanId] = useState(() => getSavedPreviewPlanId(userId));
  const currentPlan = useMemo(
    () => MEMBERSHIP_PLANS.find((p) => p.id === previewPlanId) || MEMBERSHIP_PLANS[0],
    [previewPlanId]
  );

  useEffect(() => {
    setPreviewPlanId(getSavedPreviewPlanId(userId));
  }, [userId]);

  const handleSelectPreviewPlan = (planId) => {
    setPreviewPlanId(planId);
    savePreviewPlanId(userId, planId);
    const chosen = MEMBERSHIP_PLANS.find((p) => p.id === planId);
    if (chosen) {
      setStatusMsg(`Preview membership updated to ${chosen.name} (local preference only — no charge).`);
    }
  };

  const [profileRecord, setProfileRecord] = useState(null);
  const [modal, setModal] = useState(null); // string | { type, profile }

  // Form states
  const [passwordForm, setPasswordForm] = useState({ next: '', confirm: '' });
  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Editable profile draft inside modal
  const [editingProfile, setEditingProfile] = useState(null);

  const deviceInfo = useMemo(() => detectDeviceSummary(), []);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && TABS.some((tab) => tab.id === t)) {
      setActiveTab(t);
    }
    const panel = searchParams.get('panel');
    if (panel === 'transfer') {
      setModal('transfer');
    }
  }, [searchParams]);

  useEffect(() => {
    const sync = () => {
      setProfiles(getProfiles(userId));
      setActiveProfile(getActiveProfileObject(userId));
    };
    sync();
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  useEffect(() => {
    if (!supabase || !user?.id) return;
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, phone, city, created_at')
        .eq('id', user.id)
        .maybeSingle();
      if (!alive || !data) return;
      setProfileRecord(data);
      setPhoneInput(data.phone || '');
      setNameInput(data.full_name || '');
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f3f3] text-[#141414]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#e50914] border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: ROUTES.ACCOUNT }} replace />;
  }

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setStatusMsg('');
    setSearchParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true });
  };

  const handleSignOut = async () => {
    await signOut();
    clearSelectedProfile(userId);
    navigate(ROUTES.LOGIN, { replace: true });
  };

  const handleSignOutAllDevices = async () => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    setBusy(false);
    if (error) {
      showToast(error.message || 'Unable to sign out all devices.', { tone: 'error' });
      return;
    }
    clearSelectedProfile(userId);
    showToast('Signed out of all active devices.');
    navigate(ROUTES.LOGIN, { replace: true });
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    if (passwordForm.next.length < 6) {
      setStatusMsg('Password must be at least 6 characters.');
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setStatusMsg('Passwords do not match.');
      return;
    }
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: passwordForm.next });
    setBusy(false);
    if (error) {
      setStatusMsg(error.message || 'Could not update password.');
      return;
    }
    setPasswordForm({ next: '', confirm: '' });
    setModal(null);
    showToast('Password updated successfully.');
  };

  const handleSavePhone = async (e) => {
    e.preventDefault();
    if (!supabase || !user?.id) return;
    setBusy(true);
    const cleanedPhone = phoneInput.trim() || null;
    const cleanedName = nameInput.trim() || null;
    const { data, error } = await supabase
      .from('profiles')
      .update({ phone: cleanedPhone, full_name: cleanedName })
      .eq('id', user.id)
      .select('id, full_name, phone, city, created_at')
      .single();
    setBusy(false);
    if (error) {
      setStatusMsg(error.message || 'Unable to save details.');
      return;
    }
    setProfileRecord(data);
    setModal(null);
    showToast('Account contact info saved.');
  };

  const handleExportPersonalData = async () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        email: user?.email || null,
        emailVerified: Boolean(user?.email_confirmed_at),
        createdAt: user?.created_at || null,
        fullName: profileRecord?.full_name || null,
        phone: profileRecord?.phone || null,
      },
      viewerProfiles: profiles.map(({ pin, ...safe }) => safe),
      preferences: prefs,
      engagementSummary: {
        watchlistCount: watchlistIds.size,
        likedCount: likedIds.size,
      },
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'account-personal-data.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Personal data copy downloaded.');
    } catch {
      showToast('Could not generate download.', { tone: 'error' });
    }
  };

  const handlePrefToggle = (key) => {
    const next = saveViewerPrefs({ [key]: !prefs[key] });
    setPrefs(next);
    showToast('Preference updated.');
  };

  const openProfileEditor = (profile) => {
    setEditingProfile({ ...profile });
    setModal('edit-profile');
  };

  const openNewProfileModal = () => {
    setEditingProfile({
      id: '',
      isNew: true,
      name: '',
      avatarPreset: AVATAR_PRESETS[profiles.length % AVATAR_PRESETS.length].id,
      isKids: false,
      maturity: '18+',
      language: 'English',
      autoplayNext: true,
      autoplayPreviews: true,
      subtitles: false,
      locked: false,
      pin: '',
    });
    setModal('edit-profile');
  };

  const handleSaveProfileEditor = (e) => {
    e.preventDefault();
    if (!editingProfile?.name?.trim()) return;
    const pinDigits = (editingProfile.pin || '').replace(/\D/g, '').slice(0, 4);
    const isLocked = Boolean(editingProfile.locked && pinDigits.length === 4);

    if (editingProfile.isNew) {
      const updated = createProfile({ ...editingProfile, locked: isLocked, pin: pinDigits }, userId);
      setProfiles(updated);
      setActiveProfile(getActiveProfileObject(userId));
      setModal(null);
      showToast('Profile created.');
      return;
    }

    const updated = updateProfile(
      editingProfile.id,
      {
        name: editingProfile.name.trim(),
        avatarPreset: editingProfile.avatarPreset,
        isKids: editingProfile.isKids,
        maturity: editingProfile.isKids ? '7+' : editingProfile.maturity,
        language: editingProfile.language,
        autoplayNext: editingProfile.autoplayNext,
        autoplayPreviews: editingProfile.autoplayPreviews,
        subtitles: editingProfile.subtitles,
        locked: isLocked,
        pin: isLocked ? pinDigits : '',
      },
      userId
    );
    setProfiles(updated);
    setActiveProfile(getActiveProfileObject(userId));
    setModal(null);
    showToast('Profile settings saved.');
  };

  const handleDeleteProfile = (profileId) => {
    const next = profiles.filter((p) => p.id !== profileId);
    saveProfiles(next, userId);
    if (activeProfile?.id === profileId) {
      if (next[0]) setSelectedProfile(next[0].id, userId);
      else clearSelectedProfile(userId);
    }
    setProfiles(next);
    setActiveProfile(getActiveProfileObject(userId));
    setModal(null);
    showToast('Profile removed.');
  };

  const emailVerified = Boolean(user?.email_confirmed_at);
  const phoneMissing = !profileRecord?.phone;
  const memberSinceText = formatMemberSince(user?.created_at || profileRecord?.created_at);

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#141414]">
      {/* Top White Header (matches reference Account screenshots) */}
      <header className="sticky top-0 z-40 border-b border-black/10 bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1180px] items-center justify-between px-4 sm:px-6">
          <Logo to={ROUTES.HOME} size="md" variant="horizontal" />

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Account profile menu"
              className="flex items-center gap-1.5 rounded-md p-1 transition-colors hover:bg-black/5"
            >
              <ProfileAvatar
                presetId={activeProfile?.avatarPreset || 'smile-blue'}
                name={activeProfile?.name || user?.email || 'Account'}
                className="h-8 w-8 rounded-[5px]"
              />
              <ChevronDown size={15} className="text-[#4a4a4a]" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 z-50 w-52 rounded-lg border border-black/10 bg-white py-1.5 shadow-xl">
                <Link
                  to={ROUTES.HOME}
                  onClick={() => setMenuOpen(false)}
                  className="block px-4 py-2 text-[13.5px] font-medium text-[#141414] hover:bg-black/5"
                >
                  Back to Home
                </Link>
                <Link
                  to={ROUTES.PROFILES}
                  onClick={() => {
                    clearSelectedProfile();
                    setMenuOpen(false);
                  }}
                  className="block px-4 py-2 text-[13.5px] font-medium text-[#141414] hover:bg-black/5"
                >
                  Switch Profile
                </Link>
                <Link
                  to={ROUTES.HELP}
                  onClick={() => setMenuOpen(false)}
                  className="block px-4 py-2 text-[13.5px] font-medium text-[#141414] hover:bg-black/5"
                >
                  Help Center
                </Link>
                <div className="my-1 border-t border-black/10" />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-[13.5px] font-medium text-[#c11119] hover:bg-[#fff1f2]"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <main className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
          {/* Left Sidebar */}
          <aside className="md:sticky md:top-24 md:self-start">
            <Link
              to={ROUTES.HOME}
              className="mb-6 inline-flex items-center gap-2 text-[13.5px] font-medium text-[#2b2b2b] transition-colors hover:text-black"
            >
              <ArrowLeft size={16} />
              Back to Home
            </Link>

            <nav aria-label="Account sections" className="flex flex-row gap-1 overflow-x-auto pb-2 md:flex-col md:pb-0">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchTab(id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] transition-colors',
                      active
                        ? 'font-bold text-[#141414] bg-black/[0.05] md:bg-transparent'
                        : 'font-medium text-[#5c5c5c] hover:bg-black/[0.04] hover:text-[#141414]'
                    )}
                  >
                    <Icon size={18} strokeWidth={active ? 2.4 : 1.8} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Right Panel */}
          <section className="min-w-0 max-w-[760px]">
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div>
                <h1 className="text-[32px] font-bold tracking-tight text-[#141414]">Account</h1>
                <p className="mt-1 text-[14.5px] text-[#555]">Membership Details</p>

                <div className="mt-4 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <div className="p-5">
                    <span className="inline-block rounded-r-full -ml-5 bg-gradient-to-r from-[#5b21b6] via-[#9d174d] to-[#e50914] px-5 py-1 text-[12px] font-semibold text-white">
                      {memberSinceText}
                    </span>
                    <h2 className="mt-3 text-[18px] font-bold text-[#141414]">
                      {currentPlan.name} Plan
                    </h2>
                    <p className="mt-1 text-[13.5px] text-[#555]">
                      {currentPlan.resolution} · {currentPlan.monthlyLabel} (no real billing)
                    </p>
                    <p className="mt-1 text-[12.5px] text-[#737373]">
                      Account: <strong className="text-[#262626]">{user?.email}</strong>
                    </p>
                  </div>
                  <div className="border-t border-black/10">
                    <MenuRow
                      title="Manage membership"
                      onClick={() => switchTab('membership')}
                    />
                  </div>
                </div>

                <h2 className="mt-8 text-[15px] font-medium text-[#3f3f46]">Quick Links</h2>
                <div className="mt-3 divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow icon={CreditCard} title="Change plan" onClick={() => setModal('change-plan')} />
                  <MenuRow icon={CreditCard} title="Manage payment method" onClick={() => setModal('payment-info')} />
                  <MenuRow
                    icon={UserPlus}
                    title="Extra member slot"
                    subtitle="Share your profile setup with someone in your household."
                    badge={<PillBadge tone="blue">New</PillBadge>}
                    onClick={() => setModal('extra-member')}
                  />
                  <MenuRow
                    icon={MonitorSmartphone}
                    title="Manage access and devices"
                    onClick={() => switchTab('devices')}
                  />
                  <MenuRow
                    icon={Lock}
                    title="Update password"
                    onClick={() => {
                      setStatusMsg('');
                      setModal('password');
                    }}
                  />
                  <MenuRow
                    icon={Smile}
                    title="Transfer a profile"
                    onClick={() => setModal('transfer')}
                  />
                  <MenuRow
                    icon={ShieldAlert}
                    title="Adjust parental controls"
                    onClick={() => switchTab('profiles')}
                  />
                  <MenuRow
                    icon={Settings}
                    title="Edit settings"
                    subtitle="Languages, subtitles, autoplay, notifications, privacy and more"
                    onClick={() => setModal('settings')}
                  />
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    title="Manage profiles"
                    subtitle={`${profiles.length} profile${profiles.length === 1 ? '' : 's'}`}
                    onClick={() => switchTab('profiles')}
                    rightSlot={
                      <div className="flex -space-x-2">
                        {profiles.slice(0, 5).map((p) => (
                          <ProfileAvatar
                            key={p.id}
                            presetId={p.avatarPreset}
                            name={p.name}
                            className="h-7 w-7 rounded-full ring-2 ring-white"
                          />
                        ))}
                      </div>
                    }
                  />
                </div>
              </div>
            )}

            {/* MEMBERSHIP TAB */}
            {activeTab === 'membership' && (
              <div>
                <h1 className="text-[32px] font-bold tracking-tight text-[#141414]">Membership</h1>
                <p className="mt-1 text-[14.5px] text-[#555]">Plan Details</p>

                <div className="mt-4 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <div className="h-1.5 w-full bg-gradient-to-r from-[#1d4ed8] via-[#7e22ce] to-[#e50914]" />
                  <div className="p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[18px] font-bold text-[#141414]">
                        {currentPlan.name} Plan
                      </h2>
                      <PillBadge tone={currentPlan.id === 'discovery' ? 'neutral' : 'blue'}>
                        {currentPlan.badge}
                      </PillBadge>
                    </div>
                    <p className="mt-1 text-[13.5px] text-[#555]">
                      {currentPlan.resolution} · {currentPlan.profiles}. Full trailer discovery,
                      watchlist, reviews, and up to 5 profiles — no billing required.
                    </p>
                  </div>
                  <div className="divide-y divide-black/10 border-t border-black/10">
                    <MenuRow title="Change plan" onClick={() => setModal('change-plan')} />
                    <MenuRow
                      title="Extra member slot"
                      subtitle="Add or manage household viewer profiles locally."
                      badge={<PillBadge tone="blue">New</PillBadge>}
                      onClick={() => setModal('extra-member')}
                    />
                  </div>
                </div>

                <h2 className="mt-8 text-[15px] font-medium text-[#3f3f46]">Payment Info</h2>
                <div className="mt-3 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <div className="p-5">
                    <h3 className="text-[16px] font-bold text-[#141414]">No Active Billing</h3>
                    <p className="mt-1 text-[13.5px] text-[#555]">
                      This platform runs as a free entertainment discovery showcase (YouTube trailers only). No credit card is stored or charged.
                    </p>
                  </div>
                  <div className="divide-y divide-black/10 border-t border-black/10">
                    <MenuRow title="Manage payment method" onClick={() => setModal('payment-info')} />
                    <MenuRow title="Redeem gift or promo code" onClick={() => setModal('redeem')} />
                    <MenuRow title="View payment history" onClick={() => setModal('history')} />
                  </div>
                </div>

                <div className="mt-5 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    title="Sign Out of Account"
                    danger
                    onClick={handleSignOut}
                  />
                </div>
              </div>
            )}

            {/* SECURITY TAB */}
            {activeTab === 'security' && (
              <div>
                {(phoneMissing || !emailVerified) && (
                  <div className="mb-6 flex items-start gap-3 rounded-xl border border-[#f5d59d] bg-[#fae3b4] px-4 py-3.5 text-[13.5px] text-[#1f1f1f]">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#92400e]" />
                    <div>
                      <p className="font-bold">
                        {phoneMissing ? 'Add your mobile number' : 'Verify your email address'}
                      </p>
                      <p className="mt-0.5 text-[#3f3f46]">
                        {phoneMissing
                          ? 'Adding a phone number keeps your account details complete and helps with recovery. '
                          : 'Please check your inbox to verify your email address for stronger security. '}
                        {phoneMissing && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusMsg('');
                              setModal('contact');
                            }}
                            className="font-semibold underline hover:text-black"
                          >
                            Add now.
                          </button>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                <h1 className="text-[32px] font-bold tracking-tight text-[#141414]">Security</h1>
                <p className="mt-1 text-[14.5px] text-[#555]">Account Details</p>

                <div className="mt-4 divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    icon={KeyRound}
                    title="Password"
                    subtitle="Update your Supabase sign-in password"
                    onClick={() => {
                      setStatusMsg('');
                      setModal('password');
                    }}
                  />
                  <MenuRow
                    icon={Mail}
                    title="Email"
                    subtitle={
                      <span className="flex flex-col gap-0.5">
                        <span className="text-[#3f3f46]">{user?.email || 'No email'}</span>
                        {emailVerified ? (
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15803d]">
                            <CheckCircle2 size={13} /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#b91c1c]">
                            <AlertTriangle size={13} /> Needs verification
                          </span>
                        )}
                      </span>
                    }
                    onClick={() => setModal('email-info')}
                  />
                  <MenuRow
                    icon={Smartphone}
                    title="Mobile phone"
                    subtitle={
                      <span className="flex flex-col gap-0.5">
                        <span className="text-[#3f3f46]">
                          {profileRecord?.phone || 'Not added yet'}
                        </span>
                        {phoneMissing && (
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#b91c1c]">
                            <AlertTriangle size={13} /> Needs phone number
                          </span>
                        )}
                      </span>
                    }
                    onClick={() => {
                      setStatusMsg('');
                      setModal('contact');
                    }}
                  />
                </div>

                <h2 className="mt-8 text-[15px] font-medium text-[#3f3f46]">Access and Privacy</h2>
                <div className="mt-3 divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    icon={MonitorSmartphone}
                    title="Access and devices"
                    subtitle="Manage signed-in devices"
                    onClick={() => switchTab('devices')}
                  />
                  <MenuRow
                    icon={Smile}
                    title="Profile Transfer"
                    subtitle={prefs.profileTransferEnabled ? 'On' : 'Off'}
                    badge={<PillBadge tone="blue">New</PillBadge>}
                    onClick={() => handlePrefToggle('profileTransferEnabled')}
                  />
                  <MenuRow
                    icon={Download}
                    title="Personal info access"
                    subtitle="Download a JSON copy of your account data"
                    onClick={handleExportPersonalData}
                  />
                  <MenuRow
                    icon={FlaskConical}
                    title="Feature testing"
                    subtitle={prefs.featureTestingEnabled ? 'On' : 'Off'}
                    onClick={() => handlePrefToggle('featureTestingEnabled')}
                  />
                </div>

                <div className="mt-5 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    title="Delete Account"
                    danger
                    onClick={() => setModal('delete-account')}
                  />
                </div>
              </div>
            )}

            {/* DEVICES TAB */}
            {activeTab === 'devices' && (
              <div>
                <h1 className="text-[32px] font-bold tracking-tight text-[#141414]">Devices</h1>
                <p className="mt-1 text-[14.5px] text-[#555]">Account Access</p>

                <div className="mt-4 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <div className="p-5">
                    <div className="flex items-start gap-3.5">
                      <MonitorSmartphone size={22} className="mt-0.5 shrink-0 text-[#2b2b2b]" />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[15.5px] font-bold text-[#141414]">
                            {deviceInfo.os} — {deviceInfo.browser}
                          </h2>
                          <PillBadge tone="green">Current Device</PillBadge>
                        </div>
                        <p className="mt-1 text-[13px] text-[#5c5c5c]">
                          Signed in as {user?.email}. You can remotely sign out of all active browser sessions anytime.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="border-t border-black/10">
                    <MenuRow
                      title={busy ? 'Signing out all devices…' : 'Sign out of all devices'}
                      danger
                      onClick={handleSignOutAllDevices}
                    />
                  </div>
                </div>

                <h2 className="mt-8 text-[15px] font-medium text-[#3f3f46]">Mobile Downloads</h2>
                <div className="mt-3 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    icon={Download}
                    title="Offline downloads"
                    subtitle="Not applicable — this platform streams YouTube trailers only."
                    onClick={() => setModal('downloads-info')}
                  />
                </div>
              </div>
            )}

            {/* PROFILES TAB */}
            {activeTab === 'profiles' && (
              <div>
                <h1 className="text-[32px] font-bold tracking-tight text-[#141414]">Profiles</h1>
                <p className="mt-1 text-[14.5px] text-[#555]">Parental Controls and Permissions</p>

                <div className="mt-4 divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  <MenuRow
                    icon={ShieldAlert}
                    title="Adjust parental controls"
                    subtitle="Set maturity ratings & optional 4-digit profile lock PIN"
                    onClick={() => (activeProfile ? openProfileEditor(activeProfile) : openNewProfileModal())}
                  />
                  <MenuRow
                    icon={Smile}
                    title="Transfer a profile"
                    subtitle="Review profile preferences or export settings"
                    onClick={() => setModal('transfer')}
                  />
                </div>

                <h2 className="mt-8 text-[15px] font-medium text-[#3f3f46]">Profile Settings</h2>
                <div className="mt-3 divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
                  {profiles.length === 0 ? (
                    <div className="p-6 text-center text-[14px] text-[#555]">
                      No profiles created yet. Click <strong>Add Profile</strong> below to create your first profile and optionally add a 4-digit lock PIN.
                    </div>
                  ) : (
                    profiles.map((profile) => {
                      const isCurrent = activeProfile && profile.id === activeProfile.id;
                      return (
                        <button
                          key={profile.id}
                          type="button"
                          onClick={() => openProfileEditor(profile)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f5f5f5]"
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <ProfileAvatar
                              presetId={profile.avatarPreset}
                              name={profile.name}
                              className="h-10 w-10 rounded-[6px]"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[15px] font-bold text-[#141414]">
                                  {profile.name}
                                </span>
                                {profile.locked && <Lock size={13} className="text-[#555]" />}
                              </div>
                              <p className="text-[12.5px] text-[#6b7280]">
                                {profile.maturity} · {profile.language}
                                {profile.isKids ? ' · Kids' : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            {isCurrent && <PillBadge tone="blue">Now Watching</PillBadge>}
                            <ChevronRight size={18} className="text-[#4a4a4a]" />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {profiles.length < 5 && (
                  <button
                    type="button"
                    onClick={openNewProfileModal}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-black/15 bg-white px-4 py-2.5 text-[14px] font-semibold text-[#141414] shadow-sm transition-colors hover:bg-black/5"
                  >
                    <UserPlus size={16} />
                    Add Profile
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Light Editorial Footer (matches reference Account pages) */}
      <footer className="mt-14 border-t border-black/10 bg-white px-4 py-10 text-[#555] sm:px-6">
        <div className="mx-auto max-w-[1180px]">
          <p className="mb-5 text-[14px]">
            Questions?{' '}
            <Link to={ROUTES.HELP} className="underline hover:text-black">
              Contact Us
            </Link>
          </p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] underline sm:grid-cols-4">
            <Link to={ROUTES.HOME} className="hover:text-black">Home</Link>
            <Link to={ROUTES.MOVIES} className="hover:text-black">Explore Catalog</Link>
            <Link to={ROUTES.MY_NETFLIX} className="hover:text-black">My List</Link>
            <Link to={ROUTES.HELP} className="hover:text-black">Help Center</Link>
            <button type="button" onClick={() => switchTab('security')} className="text-left underline hover:text-black">
              Privacy &amp; Security
            </button>
            <button type="button" onClick={() => switchTab('profiles')} className="text-left underline hover:text-black">
              Parental Controls
            </button>
            <button type="button" onClick={() => switchTab('devices')} className="text-left underline hover:text-black">
              Devices
            </button>
            <button type="button" onClick={() => setModal('settings')} className="text-left underline hover:text-black">
              Language &amp; Subtitles
            </button>
          </div>
          <div className="mt-6">
            <span className="inline-flex items-center gap-2 rounded border border-black/20 px-3 py-1.5 text-[12.5px] text-[#333]">
              <Globe size={14} />
              {prefs.interfaceLanguage}
            </span>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      {modal === 'password' && (
        <LightModal title="Update Password" onClose={() => setModal(null)}>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">New password</label>
              <input
                type="password"
                value={passwordForm.next}
                onChange={(e) => setPasswordForm((f) => ({ ...f, next: e.target.value }))}
                minLength={6}
                required
                className="w-full rounded-lg border border-black/20 px-3 py-2.5 text-[14px] focus:border-[#e50914] focus:outline-none focus:ring-1 focus:ring-[#e50914]"
                placeholder="At least 6 characters"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Confirm new password</label>
              <input
                type="password"
                value={passwordForm.confirm}
                onChange={(e) => setPasswordForm((f) => ({ ...f, confirm: e.target.value }))}
                minLength={6}
                required
                className="w-full rounded-lg border border-black/20 px-3 py-2.5 text-[14px] focus:border-[#e50914] focus:outline-none focus:ring-1 focus:ring-[#e50914]"
                placeholder="Repeat password"
              />
            </div>
            {statusMsg && <p className="text-[13px] font-medium text-[#b91c1c]">{statusMsg}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119] disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save Password'}
              </button>
            </div>
          </form>
        </LightModal>
      )}

      {modal === 'contact' && (
        <LightModal title="Update Name & Mobile Number" onClose={() => setModal(null)}>
          <form onSubmit={handleSavePhone} className="space-y-4">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Full name</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-lg border border-black/20 px-3 py-2.5 text-[14px] focus:border-[#e50914] focus:outline-none focus:ring-1 focus:ring-[#e50914]"
                placeholder="Your full name"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Mobile phone</label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full rounded-lg border border-black/20 px-3 py-2.5 text-[14px] focus:border-[#e50914] focus:outline-none focus:ring-1 focus:ring-[#e50914]"
                placeholder="e.g. +92 300 0000000"
              />
            </div>
            {statusMsg && <p className="text-[13px] font-medium text-[#b91c1c]">{statusMsg}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119] disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save Details'}
              </button>
            </div>
          </form>
        </LightModal>
      )}

      {modal === 'edit-profile' && editingProfile && (
        <LightModal
          title={editingProfile.isNew ? 'Add Profile' : `Edit Profile: ${editingProfile.name}`}
          onClose={() => setModal(null)}
        >
          <form onSubmit={handleSaveProfileEditor} className="space-y-4">
            <div className="flex items-center gap-4">
              <ProfileAvatar
                presetId={editingProfile.avatarPreset}
                name={editingProfile.name}
                className="h-14 w-14 rounded-lg"
              />
              <div className="flex flex-wrap gap-2">
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEditingProfile((p) => ({ ...p, avatarPreset: preset.id }))}
                    className={cn(
                      'rounded-lg p-0.5 transition-all',
                      editingProfile.avatarPreset === preset.id
                        ? 'ring-2 ring-[#e50914]'
                        : 'opacity-75 hover:opacity-100'
                    )}
                    title={preset.label}
                  >
                    <ProfileAvatar presetId={preset.id} name={preset.label} className="h-9 w-9 rounded-md" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-semibold">Profile name</label>
              <input
                type="text"
                value={editingProfile.name}
                onChange={(e) => setEditingProfile((p) => ({ ...p, name: e.target.value }))}
                maxLength={24}
                required
                className="w-full rounded-lg border border-black/20 px-3 py-2 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[13px] font-semibold">Language</label>
                <select
                  value={editingProfile.language}
                  onChange={(e) => setEditingProfile((p) => ({ ...p, language: e.target.value }))}
                  className="w-full rounded-lg border border-black/20 px-3 py-2 text-[14px]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>{lang}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-semibold">Maturity rating</label>
                <select
                  disabled={editingProfile.isKids}
                  value={editingProfile.isKids ? '7+' : editingProfile.maturity}
                  onChange={(e) => setEditingProfile((p) => ({ ...p, maturity: e.target.value }))}
                  className="w-full rounded-lg border border-black/20 px-3 py-2 text-[14px] disabled:bg-black/5"
                >
                  {MATURITY_LEVELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label} — {m.desc}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border border-black/10 bg-[#fafafa] p-3.5 text-[13.5px]">
              <label className="flex items-center justify-between gap-3">
                <span>Kids profile (restricts to 7+)</span>
                <input
                  type="checkbox"
                  checked={editingProfile.isKids}
                  onChange={(e) =>
                    setEditingProfile((p) => ({
                      ...p,
                      isKids: e.target.checked,
                      maturity: e.target.checked ? '7+' : p.maturity,
                    }))
                  }
                  className="h-4 w-4 rounded accent-[#e50914]"
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>Autoplay trailer previews on hover</span>
                <input
                  type="checkbox"
                  checked={editingProfile.autoplayPreviews}
                  onChange={(e) =>
                    setEditingProfile((p) => ({ ...p, autoplayPreviews: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[#e50914]"
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>Prefer subtitles on trailers</span>
                <input
                  type="checkbox"
                  checked={editingProfile.subtitles}
                  onChange={(e) =>
                    setEditingProfile((p) => ({ ...p, subtitles: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[#e50914]"
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>Profile Lock (4-digit PIN)</span>
                <input
                  type="checkbox"
                  checked={editingProfile.locked}
                  onChange={(e) =>
                    setEditingProfile((p) => ({ ...p, locked: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[#e50914]"
                />
              </label>
              {editingProfile.locked && (
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={editingProfile.pin}
                  onChange={(e) =>
                    setEditingProfile((p) => ({
                      ...p,
                      pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                    }))
                  }
                  placeholder="Enter 4-digit PIN"
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2 text-[14px] tracking-widest"
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {!editingProfile.isNew && profiles.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handleDeleteProfile(editingProfile.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13.5px] font-semibold text-[#c11119] hover:bg-[#fff1f2]"
                >
                  <Trash2 size={15} />
                  Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-black/15 px-4 py-2 text-[14px] font-semibold hover:bg-black/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#e50914] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#c11119]"
                >
                  {editingProfile.isNew ? 'Create Profile' : 'Save Profile'}
                </button>
              </div>
            </div>
          </form>
        </LightModal>
      )}

      {modal === 'settings' && (
        <LightModal title="Playback & Interface Settings" onClose={() => setModal(null)}>
          <div className="space-y-4 text-[14px]">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Interface language</label>
              <select
                value={prefs.interfaceLanguage}
                onChange={(e) => {
                  setPrefs(saveViewerPrefs({ interfaceLanguage: e.target.value }));
                  showToast('Language updated.');
                }}
                className="w-full rounded-lg border border-black/20 px-3 py-2 text-[14px]"
              >
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-black/10 p-3">
              <span>Email notifications &amp; trailer updates</span>
              <input
                type="checkbox"
                checked={prefs.emailNotifications}
                onChange={() => handlePrefToggle('emailNotifications')}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-black/10 p-3">
              <span>Feature testing (early UI enhancements)</span>
              <input
                type="checkbox"
                checked={prefs.featureTestingEnabled}
                onChange={() => handlePrefToggle('featureTestingEnabled')}
                className="h-4 w-4 accent-[#e50914]"
              />
            </label>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-[#141414] px-5 py-2 text-[14px] font-semibold text-white hover:bg-black"
              >
                Done
              </button>
            </div>
          </div>
        </LightModal>
      )}

      {['change-plan', 'payment-info', 'extra-member', 'transfer', 'redeem', 'history', 'email-info', 'downloads-info', 'delete-account'].includes(modal) && (
        <LightModal
          wide={modal === 'change-plan'}
          title={{
            'change-plan': 'Compare Membership Plans',
            'payment-info': 'Payment Method',
            'extra-member': 'Household Viewer Profiles',
            transfer: 'Transfer a Profile',
            redeem: 'Redeem Promo Code',
            history: 'Payment History',
            'email-info': 'Account Email',
            'downloads-info': 'Mobile Downloads',
            'delete-account': 'Delete Account Request',
          }[modal]}
          onClose={() => setModal(null)}
        >
          <div className="space-y-4 text-[14px] text-[#3f3f46]">
            {modal === 'change-plan' && (
              <PlanComparisonPanel
                selectedPlanId={previewPlanId}
                onSelectPlan={handleSelectPreviewPlan}
              />
            )}
            {modal === 'payment-info' && (
              <p>
                No payment card or billing method is required or stored on this platform.
              </p>
            )}
            {modal === 'extra-member' && (
              <p>
                You can create up to <strong>5 viewer profiles</strong> (including Kids) right inside the <strong>Profiles</strong> tab at no cost.
              </p>
            )}
            {modal === 'transfer' && (
              <p>
                Profile transfer lets you export a backup of your saved preferences, watchlist count, and likes. Enable <strong>Profile Transfer</strong> in Security or download your data copy anytime.
              </p>
            )}
            {modal === 'redeem' && (
              <p>
                Promo and gift codes are not needed — all catalog discovery and YouTube trailer previews are already free.
              </p>
            )}
            {modal === 'history' && (
              <p>
                There are no billing transactions on your account.
              </p>
            )}
            {modal === 'email-info' && (
              <p>
                Your account email is <strong>{user?.email}</strong> ({emailVerified ? 'Verified' : 'Pending email verification'}). Check your inbox if you need to confirm your account link.
              </p>
            )}
            {modal === 'downloads-info' && (
              <p>
                Offline video downloads are not supported because all previews play directly through embedded YouTube trailers.
              </p>
            )}
            {modal === 'delete-account' && (
              <p>
                For security, permanent account deletion cannot be completed directly from the browser. Please contact the platform administrator via the <Link to={ROUTES.HELP} className="font-semibold underline text-black">Help Center</Link> to request removal of your account data.
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {modal === 'transfer' && (
                <button
                  type="button"
                  onClick={handleExportPersonalData}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-black/20 px-4 py-2 text-[13.5px] font-semibold text-[#141414] hover:bg-black/5"
                >
                  <Download size={15} />
                  Download Profile Copy
                </button>
              )}
              {modal === 'extra-member' && (
                <button
                  type="button"
                  onClick={() => {
                    setModal(null);
                    switchTab('profiles');
                  }}
                  className="rounded-lg bg-[#e50914] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#c11119]"
                >
                  Open Profiles
                </button>
              )}
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg bg-[#141414] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-black"
              >
                Close
              </button>
            </div>
          </div>
        </LightModal>
      )}
    </div>
  );
}
