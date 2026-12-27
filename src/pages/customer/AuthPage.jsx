import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  XCircle,
} from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { supabase } from '../../lib/supabaseClient';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapAuthError(err) {
  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please confirm your email address using the link we sent before signing in.';
  }
  if (msg.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (msg.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  return err?.message || 'Unable to complete authentication. Please try again.';
}

/**
 * Multi-step dark-crimson Supabase Auth experience matching the uploaded reference screens:
 *  - Step 1 (`email`): "Enter your info to sign in" (validates email, bold red Continue CTA)
 *  - Step 2 (`credentials`): "Review to continue" (email pill with Change link, Sign In / Create Account)
 *  - Step 3 (`check_email`): "Tap the link in your email" (email confirmation + resend link)
 *  - Uses real Supabase Auth (`signInWithPassword`, `signUp`, `resend`) with zero fake data.
 */
export default function AuthPage({ defaultMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authReady, refreshAdminStatus, showToast } = useEngagement();

  const [step, setStep] = useState('email'); // 'email' | 'credentials' | 'check_email'
  const [mode, setMode] = useState(defaultMode === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [optInUpdates, setOptInUpdates] = useState(false);

  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  const redirectTo =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : ROUTES.HOME;

  useEffect(() => {
    setMode(defaultMode === 'register' ? 'register' : 'login');
  }, [defaultMode]);

  useEffect(() => {
    if (authReady && isAuthenticated && step !== 'check_email') {
      navigate(redirectTo, { replace: true });
    }
  }, [authReady, isAuthenticated, navigate, redirectTo, step]);

  const handleEmailContinue = (e) => {
    e.preventDefault();
    setFormError('');
    const trimmed = email.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) {
      setFieldError('Please enter a valid email address.');
      return;
    }
    setFieldError('');
    setEmail(trimmed);
    setStep('credentials');
  };

  const handleChangeEmail = () => {
    setFormError('');
    setFieldError('');
    setPassword('');
    setConfirmPassword('');
    setResendSuccess(false);
    setStep('email');
  };

  const handleSubmitCredentials = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldError('');

    if (!supabase) {
      setFormError(
        'Backend is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.'
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setFieldError('Please enter a valid email address.');
      setStep('email');
      return;
    }

    if (!password || password.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setFormError(mapAuthError(error));
          return;
        }
        if (data?.session) {
          await refreshAdminStatus();
          showToast('Signed in successfully.');
          navigate(redirectTo, { replace: true });
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim() || undefined,
              marketing_opt_in: optInUpdates,
            },
          },
        });
        if (error) {
          setFormError(mapAuthError(error));
          return;
        }
        if (data?.session) {
          showToast('Account created successfully.');
          navigate(redirectTo, { replace: true });
        } else {
          setStep('check_email');
        }
      }
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendLink = async () => {
    if (!supabase || !email.trim()) return;
    setResending(true);
    setResendSuccess(false);
    setFormError('');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      });
      if (error) {
        setFormError(mapAuthError(error));
      } else {
        setResendSuccess(true);
      }
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const backendMissing = !supabase;

  return (
    <div className="w-full space-y-5">
      {backendMissing && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/50 px-4 py-3 text-[13px] text-red-200">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-400" />
          <p>
            Supabase is not configured. Ensure <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> are set in <code>.env.local</code>.
          </p>
        </div>
      )}

      {/* STEP 1: Enter your info to sign in (matches screenshot 2) */}
      {step === 'email' && (
        <form onSubmit={handleEmailContinue} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[32px]">
              Enter your info to sign in
            </h1>
            <p className="text-[16px] text-[#bcbcc2]">
              Or get started with a new account.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <div className="relative">
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldError) setFieldError('');
                }}
                placeholder="Email address"
                aria-invalid={Boolean(fieldError)}
                className={cn(
                  'h-14 w-full rounded-[4px] border bg-black/45 px-4 text-[16px] text-white placeholder:text-[#b3b3b3] focus:outline-none focus:ring-2',
                  fieldError
                    ? 'border-[#e50914] focus:border-[#e50914] focus:ring-[#e50914]/35'
                    : 'border-white/35 focus:border-white focus:ring-white/25'
                )}
              />
            </div>

            {fieldError && (
              <p role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff4d4f]">
                <XCircle size={15} className="shrink-0" />
                {fieldError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={backendMissing}
            className="inline-flex h-12 w-full items-center justify-center rounded-[4px] bg-[#E50914] px-4 text-[16px] font-semibold text-white transition-colors hover:bg-[#f6121d] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue
          </button>

          {/* Collapsible Get Help */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setHelpOpen((prev) => !prev)}
              aria-expanded={helpOpen}
              className="inline-flex items-center gap-1 text-[14px] font-medium text-white hover:underline"
            >
              Get Help
              <ChevronDown
                size={16}
                className={cn('transition-transform duration-150', helpOpen && 'rotate-180')}
              />
            </button>

            {helpOpen && (
              <div className="mt-3 space-y-2 rounded-md border border-white/10 bg-black/45 p-3.5 text-[13px] leading-relaxed text-[#d4d4d8]">
                <p>
                  Use your registered Supabase email and password to sign in, or create a new
                  account on the next step.
                </p>
                <p>
                  Admin access is verified strictly on the server via database role policies.
                </p>
                <Link to={ROUTES.HOME} className="inline-block text-white underline">
                  Browse as guest instead
                </Link>
              </div>
            )}
          </div>
        </form>
      )}

      {/* STEP 2: Review to continue / Sign In or Create Account (matches screenshot 1) */}
      {step === 'credentials' && (
        <form onSubmit={handleSubmitCredentials} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[32px]">
              {mode === 'login' ? 'Review to continue' : 'Create your account'}
            </h1>
          </div>

          {/* Read-only email pill with Change link */}
          <div className="flex items-center justify-between gap-3 rounded-[4px] bg-[#3f3738]/85 px-4 py-3.5 text-[15px]">
            <span className="truncate font-medium text-white">{email}</span>
            <button
              type="button"
              onClick={handleChangeEmail}
              className="shrink-0 text-[13px] font-semibold text-white underline underline-offset-2 hover:text-[#e5e5e7]"
            >
              Change
            </button>
          </div>

          {/* Mode Toggle Pills */}
          <div className="grid grid-cols-2 gap-1 rounded-[4px] bg-white/[0.08] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setFormError('');
              }}
              className={cn(
                'rounded-[3px] py-2 text-[13.5px] font-semibold transition-colors',
                mode === 'login' ? 'bg-white text-[#141414]' : 'text-[#d4d4d8] hover:text-white'
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setFormError('');
              }}
              className={cn(
                'rounded-[3px] py-2 text-[13.5px] font-semibold transition-colors',
                mode === 'register' ? 'bg-white text-[#141414]' : 'text-[#d4d4d8] hover:text-white'
              )}
            >
              Create Account
            </button>
          </div>

          {mode === 'register' && (
            <div>
              <input
                id="auth-fullname"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name (optional)"
                className="h-13 w-full rounded-[4px] border border-white/30 bg-black/45 px-4 py-3.5 text-[15px] text-white placeholder:text-[#b3b3b3] focus:border-white focus:outline-none focus:ring-2 focus:ring-white/25"
              />
            </div>
          )}

          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Password"
              className="w-full rounded-[4px] border border-white/30 bg-black/45 px-4 py-3.5 pr-12 text-[15px] text-white placeholder:text-[#b3b3b3] focus:border-white focus:outline-none focus:ring-2 focus:ring-white/25"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#b3b3b3] hover:text-white"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {mode === 'register' && (
            <input
              id="auth-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Confirm password"
              className="w-full rounded-[4px] border border-white/30 bg-black/45 px-4 py-3.5 text-[15px] text-white placeholder:text-[#b3b3b3] focus:border-white focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          )}

          {mode === 'register' && (
            <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-[#e5e5e7]">
              <input
                type="checkbox"
                checked={optInUpdates}
                onChange={(e) => setOptInUpdates(e.target.checked)}
                className="h-4 w-4 rounded border-white/40 bg-transparent text-[#E50914] focus:ring-[#E50914]"
              />
              <span>Yes, please email me platform updates. (optional)</span>
            </label>
          )}

          {formError && (
            <p role="alert" className="flex items-start gap-2 rounded bg-red-950/55 px-3 py-2.5 text-[13px] font-medium text-[#ff6b6b] ring-1 ring-red-500/35">
              <XCircle size={16} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || backendMissing}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[4px] bg-[#E50914] px-4 text-[16px] font-semibold text-white transition-colors hover:bg-[#f6121d] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 size={18} className="animate-spin" />}
            {mode === 'login' ? 'Continue' : 'Create Account'}
          </button>

          <button
            type="button"
            onClick={() => setHelpOpen((prev) => !prev)}
            aria-expanded={helpOpen}
            className="inline-flex items-center gap-1 pt-1 text-[14px] font-medium text-white hover:underline"
          >
            Get Help
            <ChevronDown
              size={16}
              className={cn('transition-transform duration-150', helpOpen && 'rotate-180')}
            />
          </button>

          {helpOpen && (
            <div className="space-y-1.5 rounded-md border border-white/10 bg-black/45 p-3.5 text-[13px] text-[#d4d4d8]">
              <p>Password must be at least 6 characters.</p>
              <p>
                If this is your first time, switch to <strong>Create Account</strong> above.
              </p>
            </div>
          )}
        </form>
      )}

      {/* STEP 3: Tap the link in your email (matches screenshot 3) */}
      {step === 'check_email' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="flex items-center gap-2.5 text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[32px]">
              <MailCheck size={28} className="shrink-0 text-[#E50914]" />
              Tap the link in your email
            </h1>
            <p className="text-[15.5px] leading-relaxed text-[#d4d4d8]">
              We sent a sign-up link to the email below. Simply tap the link to confirm your
              account, then sign in.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[4px] bg-[#3f3738]/85 px-4 py-3.5 text-[15px]">
            <span className="truncate font-medium text-white">{email}</span>
            <button
              type="button"
              onClick={handleChangeEmail}
              className="shrink-0 text-[13px] font-semibold text-white underline underline-offset-2 hover:text-[#e5e5e7]"
            >
              Change
            </button>
          </div>

          <p className="text-[14px] text-[#d4d4d8]">
            Didn&apos;t get a link? Check your spam or{' '}
            <button
              type="button"
              disabled={resending}
              onClick={handleResendLink}
              className="font-semibold text-white underline underline-offset-2 hover:text-[#e5e5e7] disabled:opacity-50"
            >
              {resending ? 'sending...' : 'resend it'}
            </button>
            .
          </p>

          {resendSuccess && (
            <p className="flex items-center gap-1.5 text-[13px] text-emerald-300">
              <CheckCircle2 size={15} />
              Confirmation email re-sent. Please check your inbox.
            </p>
          )}

          {formError && (
            <p role="alert" className="flex items-start gap-2 rounded bg-red-950/55 px-3 py-2.5 text-[13px] text-[#ff6b6b] ring-1 ring-red-500/35">
              <XCircle size={16} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setMode('login');
              setStep('credentials');
            }}
            className="inline-flex h-11 w-full items-center justify-center rounded-[4px] border border-white/25 bg-white/10 text-[14.5px] font-semibold text-white transition-colors hover:bg-white/20"
          >
            Back to Sign In
          </button>
        </div>
      )}
    </div>
  );
}
