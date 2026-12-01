import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, KeyRound, Lock, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOrganization } from '../../contexts/OrganizationContext';
import { apiRequest } from '../../lib/api';

type PortalKind = 'super_admin' | 'admin' | 'member';

const PORTAL_META: Record<
  PortalKind,
  {
    title: string;
    subtitle: string;
    redirectPath: string;
    identifierLabel: string;
    identifierPlaceholder: string;
  }
> = {
  super_admin: {
    title: 'Super Admin Console',
    subtitle: 'Single designated technical & organizational administrator sign-in.',
    redirectPath: '/super-admin/dashboard',
    identifierLabel: 'Super Admin Email',
    identifierPlaceholder: 'mr.eli@gmail.com',
  },
  admin: {
    title: 'Executive & Department Portal',
    subtitle: 'Authorized sign-in for Executive Officers and Department Heads.',
    redirectPath: '/admin/dashboard',
    identifierLabel: 'Email or Phone Number',
    identifierPlaceholder: 'Enter email or 024XXXXXXX',
  },
  member: {
    title: 'Member Dues & Contributions',
    subtitle: 'Sign in with your member credentials to pay dues or contributions and view your personal history.',
    redirectPath: '/member/dues',
    identifierLabel: 'Registered Email or Phone Number',
    identifierPlaceholder: 'Enter 024XXXXXXX or email',
  },
};

export const PortalLoginPage: React.FC<{ portal: PortalKind }> = ({ portal }) => {
  const { signIn, signOut, session, roles, loading, authError, email: signedInEmail } = useAuth();
  const { organization, systemStatus, refreshPublicData } = useOrganization();
  const navigate = useNavigate();

  const meta = PORTAL_META[portal];
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One-time Super Admin provisioning state (only active when 0 super_admin accounts exist)
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('mr.eli@gmail.com');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [setupSuccess, setSetupSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !session || roles.length === 0) return;
    if (portal === 'super_admin' && roles.includes('super_admin')) {
      navigate('/super-admin/dashboard', { replace: true });
    } else if (
      portal === 'admin' &&
      (roles.includes('super_admin') || roles.includes('executive') || roles.includes('department_head'))
    ) {
      navigate('/admin/dashboard', { replace: true });
    } else if (portal === 'member') {
      navigate('/member/dues', { replace: true });
    }
  }, [loading, session, roles, portal, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Enter your account identifier and password.');
      return;
    }
    setSubmitting(true);
    const res = await signIn(identifier, password);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
    }
  };

  const handleProvisionSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupSuccess(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/bootstrap-super-admin', {
        method: 'POST',
        body: {
          fullName: setupName,
          email: setupEmail,
          phone: setupPhone,
          password: setupPassword,
          setupToken: setupToken || undefined,
        },
      });
      setSetupSuccess('Designated Super Admin provisioned. You may now sign in below.');
      setIdentifier(setupEmail);
      await refreshPublicData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to provision Super Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const showInitialProvisioning =
    portal === 'super_admin' &&
    systemStatus?.supabaseAdminConfigured &&
    systemStatus?.migrationsApplied !== false &&
    !systemStatus.hasSuperAdmin &&
    !setupSuccess;

  const hasPortalAccess =
    (portal === 'super_admin' && roles.includes('super_admin')) ||
    (portal === 'admin' &&
      (roles.includes('super_admin') || roles.includes('executive') || roles.includes('department_head'))) ||
    (portal === 'member' && roles.length > 0);

  const showRoleMismatch = Boolean(!loading && session && roles.length > 0 && !hasPortalAccess);
  const isInvalidCreds = Boolean(
    error &&
      (error.toLowerCase().includes('invalid login credentials') ||
        error.toLowerCase().includes('invalid credentials'))
  );

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F1F8F7] px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex flex-col items-center gap-3">
            <img
              src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
              alt={organization.name}
              className="h-16 w-16 rounded-2xl border border-slate-200 bg-white object-cover shadow-sm"
            />
            <div>
              <p className="text-base font-extrabold text-[#006D77]">{organization.name}</p>
              <p className="text-xs font-medium text-slate-500">{organization.tagline || 'Amenuveve'}</p>
            </div>
          </Link>
        </div>

        {systemStatus &&
          (!systemStatus.supabasePublicConfigured ||
            (portal === 'super_admin' && !systemStatus.supabaseAdminConfigured)) && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Supabase Configuration Required
            </p>
            <p className="leading-relaxed">
              {!systemStatus.supabasePublicConfigured && !systemStatus.supabaseAdminConfigured ? (
                <>
                  Configure <span className="font-mono">VITE_SUPABASE_URL</span>,{' '}
                  <span className="font-mono">VITE_SUPABASE_ANON_KEY</span>,{' '}
                  <span className="font-mono">SUPABASE_URL</span>, and{' '}
                  <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> in Secrets, and apply the SQL migrations in{' '}
                  <span className="font-mono">/supabase/migrations/</span>.
                </>
              ) : !systemStatus.supabasePublicConfigured ? (
                <>
                  Configure <span className="font-mono">VITE_SUPABASE_URL</span> and{' '}
                  <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> in Secrets so the frontend can connect to Supabase Auth.
                </>
              ) : (
                <>
                  Public Supabase keys are active, but <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> is not configured on the server yet. Add{' '}
                  <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> (and <span className="font-mono">SUPABASE_URL</span>) in Secrets and run{' '}
                  <span className="font-mono">/supabase/migrations/</span> to unlock automatic Super Admin provisioning for{' '}
                  <span className="font-mono">mr.eli@gmail.com</span>.
                </>
              )}
            </p>
          </div>
        )}

        {systemStatus?.supabaseAdminConfigured && systemStatus.migrationsApplied === false && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Database Migrations Required
            </p>
            <p className="leading-relaxed">
              Run <span className="font-mono">/supabase/migrations/001_initial_schema.sql</span> and{' '}
              <span className="font-mono">/supabase/migrations/002_rls_and_functions.sql</span> in your Supabase SQL Editor before provisioning or signing in.
            </p>
          </div>
        )}

        {showInitialProvisioning ? (
          <form
            onSubmit={handleProvisionSuperAdmin}
            className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 text-[#006D77]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
              <h1 className="text-lg font-extrabold text-slate-900">
                Provision Designated Super Admin
              </h1>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              No Super Admin account exists yet in Supabase. Complete this one-time setup to claim the single Super Admin role. This form locks permanently once created.
            </p>

            {error && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="sa-name" className="block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                id="sa-name"
                type="text"
                required
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sa-email" className="block text-xs font-semibold text-slate-700">
                Email Address *
              </label>
              <input
                id="sa-email"
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sa-phone" className="block text-xs font-semibold text-slate-700">
                Phone Number (Optional)
              </label>
              <input
                id="sa-phone"
                type="tel"
                value={setupPhone}
                onChange={(e) => setSetupPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sa-pass" className="block text-xs font-semibold text-slate-700">
                Strong Password (min 8 chars) *
              </label>
              <input
                id="sa-pass"
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            {systemStatus?.superAdminSetupTokenRequired && (
              <div>
                <label htmlFor="sa-token" className="block text-xs font-semibold text-slate-700">
                  Deployment Setup Token *
                </label>
                <input
                  id="sa-token"
                  type="password"
                  required
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#006D77] py-2.5 text-sm font-bold text-white hover:bg-[#005861] disabled:opacity-60"
            >
              {submitting ? 'Provisioning...' : 'Create Super Admin Account'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleLogin}
            className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-5"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#006D77]">
                {portal === 'super_admin' ? (
                  <Shield className="h-5 w-5" aria-hidden="true" />
                ) : portal === 'admin' ? (
                  <Lock className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-5 w-5" aria-hidden="true" />
                )}
                <h1 className="text-lg font-extrabold text-slate-900">{meta.title}</h1>
              </div>
              <p className="text-xs text-slate-600">{meta.subtitle}</p>
            </div>

            {setupSuccess && (
              <div className="rounded-lg border border-[#00B894]/40 bg-[#F1F8F7] px-3 py-2 text-xs text-[#006D77] font-medium">
                {setupSuccess}
              </div>
            )}

            {session && (authError || showRoleMismatch) && (
              <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                <p className="font-bold">
                  Signed in as {signedInEmail || session.user.email}
                </p>
                <p className="leading-relaxed">
                  {authError ||
                    `This account (${roles.join(', ')}) does not have access to the ${meta.title}.`}
                </p>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Sign Out & Switch Account
                </button>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 space-y-1.5">
                <p className="font-semibold">{error}</p>
                {isInvalidCreds && (
                  <p className="leading-relaxed text-rose-700">
                    {!systemStatus?.supabaseAdminConfigured ? (
                      <>
                        Supabase Auth did not find a matching confirmed user/password for this email. Add{' '}
                        <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> in Secrets to unlock one-time Super Admin provisioning on{' '}
                        <Link to="/super-admin/login" className="underline font-semibold">
                          /super-admin/login
                        </Link>
                        , or create and confirm <span className="font-mono">mr.eli@gmail.com</span> inside Supabase Dashboard (Authentication → Users).
                      </>
                    ) : !systemStatus.hasSuperAdmin ? (
                      <>
                        No Super Admin account has been provisioned yet. Complete the one-time setup on{' '}
                        <Link to="/super-admin/login" className="underline font-semibold">
                          /super-admin/login
                        </Link>{' '}
                        using <span className="font-mono">mr.eli@gmail.com</span> first.
                      </>
                    ) : (
                      <>
                        Verify the email/phone and password match your confirmed user in Supabase Authentication → Users.
                      </>
                    )}
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="login-id" className="block text-xs font-semibold text-slate-700">
                {meta.identifierLabel}
              </label>
              <input
                id="login-id"
                type="text"
                autoComplete="username"
                placeholder={meta.identifierPlaceholder}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-pw" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              <input
                id="login-pw"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#006D77] py-2.5 text-sm font-bold text-white hover:bg-[#005861] disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>

            <div className="border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              {portal === 'member'
                ? 'Accounts are provisioned exclusively by the Super Admin. Self-registration is disabled.'
                : 'Protected by Supabase Authentication and Row Level Security.'}
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <Link to="/" className="font-semibold text-[#006D77] hover:underline">
            Return to Public Website
          </Link>
          {portal !== 'member' && (
            <Link to="/member/login" className="hover:text-[#006D77]">
              Member Portal
            </Link>
          )}
          {portal !== 'admin' && (
            <Link to="/admin/login" className="hover:text-[#006D77]">
              Leadership Portal
            </Link>
          )}
          {portal !== 'super_admin' && (
            <Link to="/super-admin/login" className="hover:text-[#006D77]">
              Super Admin
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
