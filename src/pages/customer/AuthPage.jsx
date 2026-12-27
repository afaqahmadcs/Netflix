import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  Phone,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { Logo } from '../../components/common';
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

function OutlinedInput({ icon: Icon, className, ...props }) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          size={17}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b3b3b3]"
        />
      )}
      <input
        {...props}
        className={cn(
          'h-[46px] w-full rounded-[6px] border border-white/45 bg-black/35 text-[14px] text-white placeholder:text-[#b3b3b3] transition-colors focus:border-white focus:bg-black/55 focus:outline-none focus:ring-1 focus:ring-white/40',
          Icon ? 'pl-10 pr-3.5' : 'px-3.5',
          className
        )}
      />
    </div>
  );
}

/**
 * Split-panel Supabase Auth experience matching the uploaded collage reference screens:
 * - Sign In: Email, Password, Sign In CTA, Forgot password?, OR, Use a sign-in code (real OTP/Magic Link).
 * - Sign Up: First/Last Name, Email, Phone (optional), Create New Password, Continue CTA, Remember me, OR, Magic Link.
 * - Confirmation View: "Tap the link in your email" with working resend action.
 */
export default function AuthPage({ defaultMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authReady, refreshAdminStatus, showToast } = useEngagement();

  const [mode, setMode] = useState(defaultMode === 'register' ? 'register' : 'login');
  const [view, setView] = useState('form'); // 'form' | 'check_email' | 'reset_sent'
  const [checkReason, setCheckReason] = useState('signup'); // 'signup' | 'otp'

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  const redirectTo =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : ROUTES.HOME;

  useEffect(() => {
    setMode(defaultMode === 'register' ? 'register' : 'login');
    setView('form');
    setFormError('');
  }, [defaultMode]);

  useEffect(() => {
    if (authReady && isAuthenticated && view !== 'check_email') {
      navigate(redirectTo, { replace: true });
    }
  }, [authReady, isAuthenticated, navigate, redirectTo, view]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setView('form');
    setFormError('');
    setResendSuccess(false);
    navigate(nextMode === 'register' ? ROUTES.REGISTER : ROUTES.LOGIN, { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!supabase) {
      setFormError('Backend is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (!password || password.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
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
        const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName || undefined,
              phone: phone.trim() || undefined,
              remember_me: rememberMe,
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
          setCheckReason('signup');
          setView('check_email');
        }
      }
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMagicLink = async () => {
    setFormError('');
    if (!supabase) {
      setFormError('Backend is not configured.');
      return;
    }
    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setFormError('Enter your email address first to receive a sign-in link.');
      return;
    }
    setOtpBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) {
        setFormError(mapAuthError(error));
        return;
      }
      setCheckReason('otp');
      setView('check_email');
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setFormError('');
    if (!supabase) {
      setFormError('Backend is not configured.');
      return;
    }
    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setFormError('Enter your email address first to reset your password.');
      return;
    }
    setOtpBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}${ROUTES.ACCOUNT}?tab=security`,
      });
      if (error) {
        setFormError(mapAuthError(error));
        return;
      }
      setView('reset_sent');
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResend = async () => {
    if (!supabase || !email.trim()) return;
    setResending(true);
    setResendSuccess(false);
    setFormError('');
    try {
      const { error } =
        checkReason === 'signup'
          ? await supabase.auth.resend({ type: 'signup', email: email.trim() })
          : await supabase.auth.signInWithOtp({
              email: email.trim(),
              options: { emailRedirectTo: window.location.origin },
            });
      if (error) setFormError(mapAuthError(error));
      else setResendSuccess(true);
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const backendMissing = !supabase;

  return (
    <div className="w-full space-y-5">
      {/* Top-Right Switch Header (matches both reference screenshots) */}
      <div className="flex items-center justify-end gap-3 text-[13px] text-[#e5e5e7]">
        <span>{mode === 'login' ? 'New user?' : 'Already have an Account?'}</span>
        <button
          type="button"
          onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          className="rounded-[5px] bg-[#E50914] px-4 py-1.5 text-[12px] font-bold tracking-wider text-white uppercase transition-colors hover:bg-[#f6121d]"
        >
          {mode === 'login' ? 'Sign Up' : 'Sign In'}
        </button>
      </div>

      {/* Compact Emblem + Heading */}
      <div className="space-y-2 pt-1">
        <Logo to={ROUTES.HOME} variant="compact" size="md" />
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white">
          {view === 'check_email'
            ? 'Tap the link in your email'
            : view === 'reset_sent'
            ? 'Password reset sent'
            : mode === 'login'
            ? 'Sign in'
            : 'Sign up'}
        </h1>
      </div>

      {backendMissing && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-[12.5px] text-red-200">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-red-400" />
          <p>
            Supabase is not configured. Check <code>.env.local</code>.
          </p>
        </div>
      )}

      {/* FORM VIEW */}
      {view === 'form' && (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === 'register' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <OutlinedInput
                icon={User}
                type="text"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First Name"
              />
              <OutlinedInput
                icon={User}
                type="text"
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last Name"
              />
            </div>
          )}

          <OutlinedInput
            icon={Mail}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Email address"
          />

          {mode === 'register' && (
            <OutlinedInput
              icon={Phone}
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number (optional)"
            />
          )}

          <div className="relative">
            <OutlinedInput
              icon={Lock}
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder={mode === 'login' ? 'Password' : 'Create New Password'}
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#b3b3b3] hover:text-white"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          {formError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md bg-red-950/60 px-3 py-2 text-[12.5px] font-medium text-[#ff6b6b] ring-1 ring-red-500/35"
            >
              <XCircle size={15} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || backendMissing}
            className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#E50914] text-[15px] font-semibold text-white transition-colors hover:bg-[#f6121d] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 size={17} className="animate-spin" />}
            {mode === 'login' ? 'Sign In' : 'Continue'}
          </button>

          {/* Sub-row: Forgot password? (Sign In) or Remember me (Sign Up) */}
          <div className="flex items-center justify-between text-[12.5px] text-[#d4d4d8]">
            {mode === 'login' ? (
              <>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/40 bg-transparent accent-[#E50914]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={otpBusy}
                  className="hover:text-white hover:underline disabled:opacity-50"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/40 bg-transparent accent-[#E50914]"
                />
                Remember me
              </label>
            )}
          </div>

          <div className="py-1 text-center text-[12px] font-semibold tracking-wider text-[#d4d4d8]">
            OR
          </div>

          {mode === 'login' ? (
            <button
              type="button"
              disabled={otpBusy || backendMissing}
              onClick={handleMagicLink}
              className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[6px] bg-white/[0.16] text-[14.5px] font-semibold text-white transition-colors hover:bg-white/[0.25] disabled:opacity-50"
            >
              {otpBusy && <Loader2 size={16} className="animate-spin" />}
              Use a sign-in code
            </button>
          ) : (
            <button
              type="button"
              disabled={otpBusy || backendMissing}
              onClick={handleMagicLink}
              className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[6px] bg-white text-[14.5px] font-semibold text-[#141414] transition-colors hover:bg-[#f1f1f1] disabled:opacity-50"
            >
              {otpBusy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} className="text-[#E50914]" />
              )}
              Continue with Email Link
            </button>
          )}
        </form>
      )}

      {/* CHECK EMAIL VIEW */}
      {view === 'check_email' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-white/15 bg-black/45 p-4 text-[14px] text-[#d4d4d8]">
            <MailCheck size={22} className="mt-0.5 shrink-0 text-[#E50914]" />
            <p className="leading-relaxed">
              We sent a {checkReason === 'signup' ? 'verification' : 'sign-in'} link to{' '}
              <strong className="text-white">{email}</strong>. Open your inbox (or Spam folder) and tap the link to continue.
            </p>
          </div>

          <p className="text-[13.5px] text-[#d4d4d8]">
            Didn&apos;t receive it?{' '}
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="font-semibold text-white underline underline-offset-2 disabled:opacity-50"
            >
              {resending ? 'sending…' : 'Resend email'}
            </button>
          </p>

          {resendSuccess && (
            <p className="flex items-center gap-1.5 text-[13px] text-emerald-300">
              <CheckCircle2 size={15} />
              Email re-sent successfully.
            </p>
          )}

          {formError && (
            <p role="alert" className="flex items-start gap-2 rounded-md bg-red-950/60 px-3 py-2 text-[12.5px] text-[#ff6b6b] ring-1 ring-red-500/35">
              <XCircle size={15} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          <button
            type="button"
            onClick={() => switchMode('login')}
            className="inline-flex h-[44px] w-full items-center justify-center rounded-[6px] bg-white/[0.16] text-[14px] font-semibold text-white hover:bg-white/[0.25]"
          >
            Back to Sign In
          </button>
        </div>
      )}

      {/* PASSWORD RESET SENT VIEW */}
      {view === 'reset_sent' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-4 text-[14px] text-emerald-100">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
            <p>
              If an account exists for <strong className="text-white">{email}</strong>, a password reset link has been sent to your inbox.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setView('form');
              setMode('login');
            }}
            className="inline-flex h-[44px] w-full items-center justify-center rounded-[6px] bg-[#E50914] text-[14px] font-semibold text-white hover:bg-[#f6121d]"
          >
            Back to Sign In
          </button>
        </div>
      )}
    </div>
  );
}
