import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown, HelpCircle, Lock, PlayCircle, ShieldCheck, UserCheck } from 'lucide-react';
import { Logo } from '../../components/common';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

const FAQS = [
  {
    icon: PlayCircle,
    q: 'Does this platform stream full movies or TV episodes?',
    a: 'No. This is an entertainment discovery showcase that embeds official YouTube trailers and teasers only.',
  },
  {
    icon: UserCheck,
    q: 'How do I manage profiles, Kids mode, or language preferences?',
    a: 'Open the top-right profile menu and select Account → Profiles (or Manage Profiles) to edit names, avatars, Kids restrictions, maturity ratings, subtitles, and autoplay settings.',
  },
  {
    icon: Lock,
    q: 'How do I change my password or sign out of all devices?',
    a: 'Go to Account → Security to update your Supabase password, add your mobile number, or export your data. Go to Account → Devices to sign out of all active browser sessions.',
  },
  {
    icon: ShieldCheck,
    q: 'Who controls platform content and catalog updates?',
    a: 'Catalog titles, trailers, artwork, and user roles are protected strictly on the server via Supabase Row Level Security. Regular accounts only control their own profiles, My List, likes, and trailer history.',
  },
];

export default function HelpCenterPage() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#141414]">
      <header className="border-b border-black/10 bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <Logo to={ROUTES.HOME} size="md" variant="horizontal" />
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 rounded-lg border border-black/15 px-3.5 py-2 text-[13.5px] font-semibold text-[#141414] hover:bg-black/5"
          >
            <ArrowLeft size={15} />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[820px] px-4 py-12 sm:px-6">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e50914] text-white">
            <HelpCircle size={22} />
          </div>
          <div>
            <h1 className="text-[30px] font-bold tracking-tight">Help Center</h1>
            <p className="text-[14px] text-[#555]">Quick answers for account, profiles, and trailer playback</p>
          </div>
        </div>

        <div className="divide-y divide-black/10 overflow-hidden rounded-xl border border-black/15 bg-white shadow-sm">
          {FAQS.map(({ icon: Icon, q, a }, idx) => {
            const open = openIdx === idx;
            return (
              <div key={q}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[#fafafa]"
                >
                  <span className="flex items-center gap-3 text-[15px] font-semibold">
                    <Icon size={18} className="shrink-0 text-[#e50914]" />
                    {q}
                  </span>
                  <ChevronDown
                    size={18}
                    className={cn('shrink-0 text-[#555] transition-transform', open && 'rotate-180')}
                  />
                </button>
                {open && (
                  <p className="px-5 pb-4 pl-[50px] text-[14px] leading-relaxed text-[#4b5563]">
                    {a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-black/15 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-[15.5px] font-bold">Need to update your account?</h2>
            <p className="text-[13px] text-[#555]">Manage security, devices, and viewer profiles in one place.</p>
          </div>
          <Link
            to={ROUTES.ACCOUNT}
            className="rounded-lg bg-[#e50914] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#c11119]"
          >
            Go to Account
          </Link>
        </div>
      </main>
    </div>
  );
}
