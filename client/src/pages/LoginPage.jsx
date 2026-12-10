import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LogIn,
  UserPlus,
  LogOut,
  AlertCircle,
  CheckCircle2,
  Database,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import {
  formatSupabaseAuthError,
  isEmailNotConfirmedError,
  isEmailRateLimitError,
  persistEmailCooldown,
  readEmailCooldownSeconds,
} from '../utils/authHelpers.js';

const EMAIL_ACTION_COOLDOWN_SECONDS = 60;

export default function LoginPage() {
  const {
    authConfigured,
    authError,
    session,
    profile,
    signIn,
    signUp,
    resendConfirmation,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || '/';

  const [mode, setMode] = useState('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [canResendForEmail, setCanResendForEmail] = useState(false);
  const [emailCooldown, setEmailCooldown] = useState(() => readEmailCooldownSeconds());
  const [serverFeedback, setServerFeedback] = useState(null);

  // Synchronous in-flight lock prevents duplicate requests on rapid double-clicks / Enter presses
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (emailCooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setEmailCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [emailCooldown]);

  const validate = () => {
    const next = {};
    if (mode === 'signup' && fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password || password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inFlightRef.current) return;

    setServerFeedback(null);
    if (!validate()) return;

    if (!authConfigured) {
      setServerFeedback({
        type: 'error',
        message:
          'Supabase credentials are not configured yet. Follow docs/DATABASE_SETUP.md to add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to client/.env.',
      });
      return;
    }

    if (mode === 'signup' && emailCooldown > 0) {
      setServerFeedback({
        type: 'error',
        message: `Please wait ${emailCooldown}s before sending another registration email.`,
      });
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const res = await signUp({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
        if (res.session) {
          navigate(redirectTarget, { replace: true });
        } else {
          setCanResendForEmail(true);
          setEmailCooldown(persistEmailCooldown(EMAIL_ACTION_COOLDOWN_SECONDS));
          setServerFeedback({
            type: 'success',
            message:
              'Account created! Check your email to confirm your address before signing in.',
          });
        }
      } else {
        await signIn({ email: email.trim(), password });
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      if (isEmailNotConfirmedError(err)) {
        setCanResendForEmail(true);
      }
      if (isEmailRateLimitError(err)) {
        setEmailCooldown(persistEmailCooldown(EMAIL_ACTION_COOLDOWN_SECONDS));
      }
      setServerFeedback({
        type: 'error',
        message: formatSupabaseAuthError(err),
      });
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (inFlightRef.current || emailCooldown > 0) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrors((prev) => ({
        ...prev,
        email: 'Enter the email address used for registration.',
      }));
      return;
    }

    inFlightRef.current = true;
    setResending(true);
    setServerFeedback(null);
    try {
      await resendConfirmation({ email: email.trim() });
      setEmailCooldown(persistEmailCooldown(EMAIL_ACTION_COOLDOWN_SECONDS));
      setServerFeedback({
        type: 'success',
        message: 'Confirmation email resent. Please check your inbox and spam folder.',
      });
    } catch (err) {
      if (isEmailRateLimitError(err)) {
        setEmailCooldown(persistEmailCooldown(EMAIL_ACTION_COOLDOWN_SECONDS));
      }
      setServerFeedback({
        type: 'error',
        message: formatSupabaseAuthError(err),
      });
    } finally {
      inFlightRef.current = false;
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">AI Newsroom Sign-In</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supabase Authentication · Case Study No. 168
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {!authConfigured && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <Database className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Supabase Setup Required</p>
              <p className="mt-0.5 opacity-90">
                Credentials are missing in <code className="font-mono-data">client/.env</code>.
                Configure <code className="font-mono-data">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono-data">VITE_SUPABASE_PUBLISHABLE_KEY</code> per{' '}
                <code className="font-mono-data">docs/DATABASE_SETUP.md</code> before signing in.
              </p>
            </div>
          </div>
        )}

        {authError && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {session && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div>
              <p className="font-semibold">
                Signed in as {profile?.full_name || session.user.email}
              </p>
              <p className="font-mono-data opacity-80">Role: {profile?.role || 'editor'}</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            disabled={submitting || resending}
            onClick={() => {
              setMode('signin');
              setErrors({});
              setServerFeedback(null);
            }}
            className={`rounded-md py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
              mode === 'signin'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            disabled={submitting || resending}
            onClick={() => {
              setMode('signup');
              setErrors({});
              setServerFeedback(null);
            }}
            className={`rounded-md py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
              mode === 'signup'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Register Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-fullname" className="block text-xs font-semibold mb-1.5">
                Full Name
              </label>
              <input
                id="auth-fullname"
                name="fullName"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Editor full name"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
              />
              {errors.fullName && (
                <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5" /> {errors.fullName}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold mb-1.5">
              Work Email
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="editor@newsroom.org"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            />
            {errors.email && (
              <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" /> {errors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            />
            {errors.password && (
              <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" /> {errors.password}
              </p>
            )}
          </div>

          {serverFeedback && (
            <div
              role="alert"
              className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                serverFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              {serverFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{serverFeedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || resending || (mode === 'signup' && emailCooldown > 0)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {mode === 'signup' ? (
              <>
                <UserPlus className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Creating Account...'
                    : emailCooldown > 0
                      ? `Wait ${emailCooldown}s before registering`
                      : 'Create Newsroom Account'}
                </span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                <span>{submitting ? 'Signing In...' : 'Sign In with Supabase'}</span>
              </>
            )}
          </button>

          {canResendForEmail && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={resending || submitting || emailCooldown > 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>
                {resending
                  ? 'Resending Confirmation...'
                  : emailCooldown > 0
                    ? `Resend available in ${emailCooldown}s`
                    : 'Resend Confirmation Email'}
              </span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
