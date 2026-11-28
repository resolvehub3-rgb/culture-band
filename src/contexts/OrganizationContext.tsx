import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import type {
  AnnouncementRecord,
  Department,
  EventRecord,
  MediaAsset,
  Organization,
  OrganizationSettings,
  ServiceRecord,
} from '../types/database';

export interface SystemStatus {
  supabasePublicConfigured: boolean;
  supabaseAdminConfigured: boolean;
  hasSuperAdmin: boolean;
  organizationId: string | null;
  migrationsApplied?: boolean;
  geminiConfigured: boolean;
  moolreConfigured: boolean;
  moolreMissing: string[];
  sasuSyncConfigured: boolean;
  sasuSyncMissing: string[];
  superAdminSetupTokenRequired: boolean;
}

export interface PublicMetrics {
  activeMembers: number;
  departmentsCount: number;
  publishedServicesCount: number;
  completedPerformancesCount: number;
}

interface OrganizationContextValue {
  loading: boolean;
  configured: boolean;
  systemStatus: SystemStatus | null;
  organization: Organization;
  settings: OrganizationSettings | null;
  services: ServiceRecord[];
  departments: Department[];
  events: EventRecord[];
  media: MediaAsset[];
  announcements: AnnouncementRecord[];
  metrics: PublicMetrics;
  refreshPublicData: () => Promise<void>;
}

const defaultOrg: Organization = {
  id: '',
  name: 'Efadzinam Borborbor Band',
  slug: 'amenuveve',
  tagline: 'Amenuveve',
  logo_url: '/assets/aistudio/logo_13648353.jpg',
};

const OrganizationContext = createContext<OrganizationContextValue | null>(null);

export const OrganizationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [organization, setOrganization] = useState<Organization>(defaultOrg);
  const [settings, setSettings] = useState<OrganizationSettings | null>(null);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [metrics, setMetrics] = useState<PublicMetrics>({
    activeMembers: 0,
    departmentsCount: 0,
    publishedServicesCount: 0,
    completedPerformancesCount: 0,
  });

  const refreshPublicData = useCallback(async () => {
    try {
      const [statusRes, bootstrapRes] = await Promise.all([
        apiRequest<SystemStatus>('/api/public/status'),
        apiRequest<{
          configured: boolean;
          organization: Organization;
          settings: OrganizationSettings | null;
          services: ServiceRecord[];
          departments: Department[];
          events: EventRecord[];
          media: MediaAsset[];
          announcements: AnnouncementRecord[];
          metrics: PublicMetrics;
        }>('/api/public/bootstrap'),
      ]);

      setSystemStatus(statusRes);
      setConfigured(bootstrapRes.configured);
      if (bootstrapRes.organization) setOrganization(bootstrapRes.organization);
      setSettings(bootstrapRes.settings);
      setServices(bootstrapRes.services || []);
      setDepartments(bootstrapRes.departments || []);
      setEvents(bootstrapRes.events || []);
      setMedia(bootstrapRes.media || []);
      setAnnouncements(bootstrapRes.announcements || []);
      setMetrics(
        bootstrapRes.metrics || {
          activeMembers: 0,
          departmentsCount: 0,
          publishedServicesCount: 0,
          completedPerformancesCount: 0,
        }
      );
    } catch {
      // Keep safe defaults
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPublicData();

    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel('public-org-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
        refreshPublicData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        refreshPublicData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
        refreshPublicData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshPublicData]);

  return (
    <OrganizationContext.Provider
      value={{
        loading,
        configured,
        systemStatus,
        organization,
        settings,
        services,
        departments,
        events,
        media,
        announcements,
        metrics,
        refreshPublicData,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
};

export function useOrganization() {
  const ctx = useContext(OrganizationContext);
  if (!ctx) throw new Error('useOrganization must be used inside OrganizationProvider');
  return ctx;
}
