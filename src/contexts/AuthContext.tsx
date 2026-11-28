import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { apiRequest } from '../lib/api';
import type { MemberRecord, Profile } from '../types/database';

export interface AuthState {
  session: Session | null;
  loading: boolean;
  authError: string | null;
  userId: string | null;
  email: string | null;
  organizationId: string | null;
  fullName: string | null;
  roles: string[];
  permissions: string[];
  headDepartmentIds: string[];
  profile: Profile | null;
  member: MemberRecord | null;
  executivePosition: { id: string; title: string; custom_permissions: string[] } | null;
  signIn: (identifier: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasRole: (role: string) => boolean;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [executivePosition, setExecutivePosition] = useState<{
    id: string;
    title: string;
    custom_permissions: string[];
  } | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [headDepartmentIds, setHeadDepartmentIds] = useState<string[]>([]);
  const [organizationId, setOrganizationId] = useState<string | null>(null);

  const loadContextFromBackend = useCallback(async (activeSession: Session | null) => {
    if (!activeSession) {
      setAuthError(null);
      setProfile(null);
      setMember(null);
      setExecutivePosition(null);
      setRoles([]);
      setPermissions([]);
      setHeadDepartmentIds([]);
      setOrganizationId(null);
      setLoading(false);
      return;
    }

    setAuthError(null);
    try {
      const res = await apiRequest<{
        auth?: {
          organizationId: string;
          roles: string[];
          permissions: string[];
          headDepartmentIds: string[];
        };
        profile?: Profile;
        member?: MemberRecord | null;
        executivePosition?: { id: string; title: string; custom_permissions: string[] } | null;
      }>('/api/admin/me', { requireAuth: true });

      if (!res?.auth?.organizationId || !res.profile) {
        const shapeErr = new Error('Backend /api/admin/me response was incomplete.') as Error & {
          status?: number;
          code?: string;
        };
        shapeErr.status = 503;
        shapeErr.code = 'BACKEND_API_UNAVAILABLE';
        throw shapeErr;
      }

      setOrganizationId(res.auth.organizationId);
      setRoles(res.auth.roles || []);
      setPermissions(res.auth.permissions || []);
      setHeadDepartmentIds(res.auth.headDepartmentIds || []);
      setProfile(res.profile);
      setMember(res.member ?? null);
      setExecutivePosition(res.executivePosition ?? null);
      if ((res.auth.roles || []).length === 0) {
        setAuthError('Your account does not have an assigned organization role yet.');
      }
    } catch (err) {
      const apiErr = err as Error & { status?: number; code?: string };
      const isServerUnconfigured =
        apiErr.status === 503 ||
        apiErr.code === 'SUPABASE_NOT_CONFIGURED' ||
        apiErr.code === 'BACKEND_API_UNAVAILABLE';

      if (isServerUnconfigured) {
        const supabase = getSupabaseClient();
        if (supabase) {
          const uid = activeSession.user.id;
          let { data: profData, error: profErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', uid)
            .maybeSingle();

          if (profErr) {
            setProfile(null);
            setRoles([]);
            setPermissions([]);
            setAuthError(
              'Database tables or RLS policies are not ready yet. Run /supabase/migrations/001_initial_schema.sql and 002_rls_and_functions.sql in Supabase SQL Editor.'
            );
            setLoading(false);
            return;
          }

          if (!profData && activeSession.user.email?.trim().toLowerCase() === 'mr.eli@gmail.com') {
            const { data: claimed } = await supabase.rpc('claim_designated_super_admin');
            if (claimed) {
              const retryProf = await supabase
                .from('profiles')
                .select('*')
                .eq('id', uid)
                .maybeSingle();
              profData = retryProf.data;
              profErr = retryProf.error;
            }
          }

          if (!profData) {
            setProfile(null);
            setRoles([]);
            setPermissions([]);
            setAuthError(
              'No Super Admin profile row exists for this account yet. Re-run the latest /supabase/migrations/002_rls_and_functions.sql in Supabase SQL Editor (or add SUPABASE_SERVICE_ROLE_KEY in Secrets) and sign in again.'
            );
            setLoading(false);
            return;
          }

          if (profData.status !== 'active') {
            setProfile(profData as Profile);
            setRoles([]);
            setPermissions([]);
            setAuthError(`Account is currently ${profData.status}.`);
            setLoading(false);
            return;
          }

          const [urRes, memberRes, execRes, headDeptsRes] = await Promise.all([
            supabase.from('user_roles').select('role_id, roles(slug)').eq('user_id', uid),
            supabase
              .from('members')
              .select('*, departments(id, name, slug), membership_categories(id, name, monthly_dues_pesewas)')
              .eq('user_id', uid)
              .maybeSingle(),
            supabase
              .from('executive_positions')
              .select('*')
              .eq('user_id', uid)
              .eq('is_active', true)
              .maybeSingle(),
            supabase.from('departments').select('id').eq('head_user_id', uid),
          ]);

          const resolvedRoles: string[] = [];
          const roleIds: string[] = [];
          for (const row of (urRes.data || []) as Array<{
            role_id: string;
            roles: { slug: string } | Array<{ slug: string }> | null;
          }>) {
            roleIds.push(row.role_id);
            if (Array.isArray(row.roles)) {
              for (const r of row.roles) resolvedRoles.push(r.slug);
            } else if (row.roles?.slug) {
              resolvedRoles.push(row.roles.slug);
            }
          }

          const permSet = new Set<string>();
          if (roleIds.length > 0) {
            const { data: rpData } = await supabase
              .from('role_permissions')
              .select('permissions(code)')
              .in('role_id', roleIds);
            for (const row of (rpData || []) as Array<{
              permissions: { code: string } | Array<{ code: string }> | null;
            }>) {
              if (Array.isArray(row.permissions)) {
                for (const p of row.permissions) permSet.add(p.code);
              } else if (row.permissions?.code) {
                permSet.add(row.permissions.code);
              }
            }
          }

          const execData = execRes.data as { id: string; title: string; custom_permissions?: string[] } | null;
          if (Array.isArray(execData?.custom_permissions)) {
            for (const p of execData.custom_permissions) permSet.add(p);
          }

          setOrganizationId(profData.organization_id);
          setRoles(resolvedRoles);
          setPermissions(Array.from(permSet));
          setHeadDepartmentIds(((headDeptsRes.data || []) as Array<{ id: string }>).map((d) => d.id));
          setProfile(profData as Profile);
          setMember((memberRes.data as MemberRecord | null) ?? null);
          setExecutivePosition(
            execData
              ? {
                  id: execData.id,
                  title: execData.title,
                  custom_permissions: execData.custom_permissions || [],
                }
              : null
          );

          if (resolvedRoles.length === 0) {
            setAuthError('Your account has a profile, but no role is assigned in user_roles.');
          }
          setLoading(false);
          return;
        }
      }

      setProfile(null);
      setRoles([]);
      setPermissions([]);
      setAuthError(apiErr.message || 'Unable to verify organization profile and role.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      loadContextFromBackend(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadContextFromBackend(nextSession);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [loadContextFromBackend]);

  const signIn = async (identifier: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.' };
    }
    setAuthError(null);
    const trimmed = identifier.trim();
    const emailToUse = trimmed.includes('@')
      ? trimmed.toLowerCase()
      : `${trimmed.replace(/[^\d]/g, '')}@member.efadzinam.internal`;

    const { error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password,
    });
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  };

  const signOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setAuthError(null);
    setProfile(null);
    setRoles([]);
    setPermissions([]);
  };

  const hasRole = useCallback(
    (role: string) => roles.includes('super_admin') || roles.includes(role),
    [roles]
  );

  const hasPermission = useCallback(
    (perm: string) => roles.includes('super_admin') || permissions.includes(perm),
    [roles, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        authError,
        userId: session?.user?.id ?? null,
        email: profile?.email ?? session?.user?.email ?? null,
        organizationId,
        fullName: profile?.full_name ?? null,
        roles,
        permissions,
        headDepartmentIds,
        profile,
        member,
        executivePosition,
        signIn,
        signOut,
        refreshProfile: () => loadContextFromBackend(session),
        hasRole,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
