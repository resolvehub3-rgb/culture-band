import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { apiRequest } from '../lib/api';
import type { MemberRecord, Profile } from '../types/database';

export interface AuthState {
  session: Session | null;
  loading: boolean;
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

    try {
      const res = await apiRequest<{
        auth: {
          organizationId: string;
          roles: string[];
          permissions: string[];
          headDepartmentIds: string[];
        };
        profile: Profile;
        member: MemberRecord | null;
        executivePosition: { id: string; title: string; custom_permissions: string[] } | null;
      }>('/api/admin/me', { requireAuth: true });

      setOrganizationId(res.auth.organizationId);
      setRoles(res.auth.roles);
      setPermissions(res.auth.permissions);
      setHeadDepartmentIds(res.auth.headDepartmentIds);
      setProfile(res.profile);
      setMember(res.member);
      setExecutivePosition(res.executivePosition);
    } catch {
      setProfile(null);
      setRoles([]);
      setPermissions([]);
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
