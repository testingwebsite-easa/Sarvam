import { Link, Navigate, useLocation } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({
  children,
  requireOrganizer = false,
  redirectTo = '/login',
}) {
  const location = useLocation();
  const { loading, isAuthenticated, isOrganizer, supabaseUser, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center bg-[#09090F] pt-24">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 animate-pulse bg-[#D7FF3F]" />
          <span className="font-mono-tech text-xs tracking-[0.22em] text-[#FFF4E4] uppercase">
            Verifying Supabase Session...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (requireOrganizer && !isOrganizer) {
    return (
      <div className="relative z-10 min-h-[85vh] pt-28 pb-24 font-sans sm:pt-32">
        <div className="mx-auto max-w-lg px-4">
          <div className="poster-card p-8 sm:p-10">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#FF287B]/50 bg-[#09090F] text-[#FF287B]">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#FF287B] uppercase">403 — Forbidden</p>
                <h1 className="text-2xl font-bold tracking-tight text-[#FFF4E4]">
                  Organizer Role Required
                </h1>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#B6AEBD]">
              You are signed in as{' '}
              <strong className="text-[#FFF4E4]">{supabaseUser?.email || 'this account'}</strong>,
              but this account does not have{' '}
              <code className="rounded bg-[#09090F] px-1.5 py-0.5 text-xs text-[#D7FF3F]">
                app_metadata.role = &quot;organizer&quot;
              </code>{' '}
              or organizer email authorization.
            </p>

            <div className="mt-4 rounded-lg border border-[#FFF4E4]/15 bg-[#09090F] p-3.5 text-xs text-[#B6AEBD]">
              <p className="font-semibold text-[#FFF4E4]">Grant organizer access in Supabase SQL Editor:</p>
              <pre className="mt-2 overflow-x-auto text-[11px] leading-relaxed text-[#D7FF3F]">
{`UPDATE auth.users
SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"organizer"}'::jsonb
WHERE email = '${supabaseUser?.email || 'organizer@example.com'}';`}
              </pre>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={signOut}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#FF287B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#ff408c]"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out &amp; Switch Account</span>
              </button>
              <Link
                to="/"
                className="inline-flex min-h-[42px] items-center rounded-lg border border-[#FFF4E4]/20 px-4 py-2 text-xs font-medium text-[#FFF4E4] hover:border-[#D7FF3F]"
              >
                Return Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
