import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';

function resolveSafeRedirect(location) {
  const fromPath = location.state?.from?.pathname;
  if (typeof fromPath === 'string' && fromPath.startsWith('/') && !fromPath.startsWith('//')) {
    return `${fromPath}${location.state?.from?.search || ''}`;
  }
  return '/admin';
}

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    loading,
    isAuthenticated,
    isOrganizer,
    supabaseEnabled,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    sendPasswordReset,
    signInWithCredentials,
  } = useAuth();

  const [authMode, setAuthMode] = useState(supabaseEnabled ? 'supabase' : 'credentials');
  const [subMode, setSubMode] = useState('signin'); // signin | signup | magic | reset
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const targetPath = resolveSafeRedirect(location);

  useEffect(() => {
    if (!loading && isAuthenticated && isOrganizer) {
      navigate(targetPath, { replace: true });
    } else if (!loading && isAuthenticated && !isOrganizer && location.state?.from) {
      navigate(targetPath, { replace: true });
    }
  }, [loading, isAuthenticated, isOrganizer, location.state?.from, navigate, targetPath]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      if (authMode === 'credentials' || !supabaseEnabled) {
        await signInWithCredentials({ username, password });
        navigate(targetPath, { replace: true });
        return;
      }

      if (subMode === 'signin') {
        const res = await signInWithEmail({ email, password });
        if (res.adminProfile) {
          navigate(targetPath, { replace: true });
        } else {
          navigate('/admin', { replace: true });
        }
        return;
      }

      if (subMode === 'signup') {
        const res = await signUpWithEmail({ email, password, fullName });
        if (res?.session) {
          setInfoMsg('Account created and signed in. Note: organizer routes require app_metadata.role = "organizer".');
        } else {
          setInfoMsg('Confirmation link sent to your email. Verify your inbox before signing in.');
        }
        return;
      }

      if (subMode === 'magic') {
        await signInWithMagicLink({ email });
        setInfoMsg('Magic sign-in link sent! Check your email inbox to finish signing in.');
        return;
      }

      if (subMode === 'reset') {
        await sendPasswordReset({ email });
        setInfoMsg('Password reset link sent to your email address.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <RouteMeta
        title="Sign In"
        description="Authenticate with Supabase Auth to access protected SARVAM 2027 organizer routes."
        noIndex
      />

      <div className="relative z-10 min-h-[85vh] pt-28 pb-24 font-sans sm:pt-32">
        <div className="mx-auto max-w-md px-4 sm:px-6">
          <div className="poster-card p-8 sm:p-10">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#D7FF3F]/40 bg-[#09090F] text-[#D7FF3F]">
                <Lock className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-[#FF287B]">
                  {supabaseEnabled ? 'Supabase Protected Access' : 'Restricted Access'}
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-[#FFF4E4]">
                  {authMode === 'supabase' && subMode === 'signup'
                    ? 'Create Account'
                    : authMode === 'supabase' && subMode === 'magic'
                    ? 'Magic Link Sign-In'
                    : authMode === 'supabase' && subMode === 'reset'
                    ? 'Reset Password'
                    : 'Organizer Sign In'}
                </h1>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#B6AEBD]">
              Sign in to access protected SARVAM 2027 routes, manage student registrations, scan QR
              passes, and edit the live festival schedule.
            </p>

            {supabaseEnabled && (
              <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg border border-[#FFF4E4]/15 bg-[#09090F] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('supabase');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    authMode === 'supabase'
                      ? 'bg-[#D7FF3F] text-[#09090F]'
                      : 'text-[#B6AEBD] hover:text-[#FFF4E4]'
                  }`}
                >
                  Supabase Auth
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('credentials');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    authMode === 'credentials'
                      ? 'bg-[#D7FF3F] text-[#09090F]'
                      : 'text-[#B6AEBD] hover:text-[#FFF4E4]'
                  }`}
                >
                  Organizer ID
                </button>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2 rounded-lg border border-[#FF287B] bg-[#FF287B]/12 px-4 py-3 text-sm text-[#FFF4E4]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#FF287B]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="mt-5 flex items-center gap-2 rounded-lg border border-[#D7FF3F] bg-[#D7FF3F]/10 px-4 py-3 text-sm text-[#FFF4E4]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D7FF3F]" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {authMode === 'supabase' && supabaseEnabled ? (
                <>
                  {subMode === 'signup' && (
                    <div>
                      <label
                        htmlFor="login-fullname"
                        className="mb-1.5 block text-sm font-medium text-[#FFF4E4]/90"
                      >
                        Full Name
                      </label>
                      <input
                        id="login-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Coordinator / Student Name"
                        className="min-h-[46px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="login-email"
                      className="mb-1.5 block text-sm font-medium text-[#FFF4E4]/90"
                    >
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="organizer@easacollege.edu"
                      className="min-h-[46px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                    />
                  </div>

                  {(subMode === 'signin' || subMode === 'signup') && (
                    <div>
                      <label
                        htmlFor="login-sb-pass"
                        className="mb-1.5 block text-sm font-medium text-[#FFF4E4]/90"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="login-sb-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete={subMode === 'signup' ? 'new-password' : 'current-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          className="min-h-[46px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] pr-12 pl-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-[#B6AEBD] hover:text-[#FFF4E4]"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#D7FF3F] px-6 py-2.5 text-sm font-semibold text-[#09090F] transition-colors hover:bg-[#FFF4E4] disabled:opacity-60"
                  >
                    {subMode === 'magic' ? (
                      <Sparkles className="h-4 w-4" />
                    ) : subMode === 'reset' ? (
                      <Mail className="h-4 w-4" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    <span>
                      {submitting
                        ? 'Please wait...'
                        : subMode === 'signup'
                        ? 'Create Supabase Account'
                        : subMode === 'magic'
                        ? 'Send Magic Link'
                        : subMode === 'reset'
                        ? 'Send Reset Email'
                        : 'Sign In with Supabase'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#B6AEBD]">
                    {subMode !== 'signin' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSubMode('signin');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="hover:text-[#D7FF3F]"
                      >
                        Back to Email Sign In
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSubMode('magic');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="hover:text-[#D7FF3F]"
                        >
                          Use Magic Link
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSubMode('reset');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="hover:text-[#D7FF3F]"
                        >
                          Forgot Password?
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSubMode('signup');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="hover:text-[#D7FF3F]"
                        >
                          Create Account
                        </button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="adm-user"
                      className="mb-1.5 block text-sm font-medium text-[#FFF4E4]/90"
                    >
                      Username
                    </label>
                    <input
                      id="adm-user"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter username"
                      className="min-h-[46px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adm-pass"
                      className="mb-1.5 block text-sm font-medium text-[#FFF4E4]/90"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="adm-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="min-h-[46px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] pr-12 pl-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-[#B6AEBD] hover:text-[#FFF4E4]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#D7FF3F] px-6 py-2.5 text-sm font-semibold text-[#09090F] transition-colors hover:bg-[#FFF4E4] disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{submitting ? 'Signing in...' : 'Sign In to Dashboard'}</span>
                  </button>
                </>
              )}
            </form>

            {!supabaseEnabled && (
              <p className="mt-4 rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] px-3 py-2 text-[11px] leading-relaxed text-[#B6AEBD]">
                Tip: Add <code className="text-[#D7FF3F]">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-[#D7FF3F]">VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
                <code className="text-[#FFF4E4]">.env</code> to enable Supabase Email, Magic Link &amp;
                Password Reset sign-in.
              </p>
            )}

            <div className="mt-6 border-t border-[#FFF4E4]/10 pt-4 text-center">
              <Link to="/" className="text-xs font-medium text-[#B6AEBD] hover:text-[#D7FF3F]">
                ← Return to Public Website
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
