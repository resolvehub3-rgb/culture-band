import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import {
  normalizeMediaAssets,
  ORGANIZATION_MEDIA_BUCKET,
  resolveMediaAssetUrl,
} from '../utils/galleryMedia';
import { extractFoundersFromSettings } from '../utils/founders';
import type {
  AnnouncementRecord,
  Department,
  EventRecord,
  FounderProfile,
  MediaAsset,
  Organization,
  OrganizationSettings,
  ServicePackage,
  ServiceRecord,
} from '../types/database';

const PUBLIC_SYNC_CHANNEL = 'amenuveve-public-sync';

export function notifyPublicContentSync() {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(PUBLIC_SYNC_CHANNEL);
    channel.postMessage({ type: 'refresh', ts: Date.now() });
    channel.close();
  } catch {
    // Ignore BroadcastChannel restriction in isolated contexts
  }
}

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
  founders: FounderProfile[];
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

  const resolveMediaWithClient = useCallback((rows: MediaAsset[]): MediaAsset[] => {
    const supabase = getSupabaseClient();
    if (!supabase) return normalizeMediaAssets(rows);
    return normalizeMediaAssets(
      rows,
      (storagePath) =>
        supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
    );
  }, []);

  const resolveServicesWithClient = useCallback((rows: ServiceRecord[]): ServiceRecord[] => {
    const supabase = getSupabaseClient();
    const resolver = supabase
      ? (storagePath: string) =>
          supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
      : undefined;
    return rows.map((srv) => ({
      ...srv,
      cover_image_url: resolveMediaAssetUrl(
        { file_url: srv.cover_image_url, storage_path: null },
        resolver
      ),
    }));
  }, []);

  const loadDirectPublicSupabase = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return false;

    const { data: primaryOrg } = await supabase
      .from('organizations')
      .select('*')
      .eq('slug', 'amenuveve')
      .maybeSingle();

    const orgRecord =
      primaryOrg ||
      (await supabase.from('organizations').select('*').limit(1).maybeSingle()).data;

    if (!orgRecord) return false;

    const orgId = (orgRecord as Organization).id;

    const [settingsRes, servicesRes, deptsRes, eventsRes, mediaRes, annRes] = await Promise.all([
      supabase
        .from('organization_settings')
        .select('*')
        .eq('organization_id', orgId)
        .maybeSingle(),
      supabase
        .from('services')
        .select('*, service_packages(*)')
        .eq('organization_id', orgId)
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      supabase
        .from('departments')
        .select('id, organization_id, name, slug, description, image_url, status, is_public')
        .eq('organization_id', orgId)
        .eq('status', 'active')
        .eq('is_public', true)
        .order('name', { ascending: true }),
      supabase
        .from('events')
        .select('id, organization_id, title, description, event_type, event_date, start_time, end_time, location, department_id, booking_id, status, is_public, cover_image_url')
        .eq('organization_id', orgId)
        .eq('is_public', true)
        .order('event_date', { ascending: true }),
      supabase
        .from('media_assets')
        .select('id, organization_id, title, description, category, media_type, file_url, storage_path, story_content, is_published, created_at')
        .eq('organization_id', orgId)
        .eq('is_published', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('announcements')
        .select('id, title, body, audience, department_id, is_pinned, published_at')
        .eq('organization_id', orgId)
        .eq('audience', 'public')
        .order('published_at', { ascending: false })
        .limit(5),
    ]);

    const normalizedServices = ((servicesRes.data || []) as Array<
      ServiceRecord & { service_packages?: ServicePackage[] }
    >).map((s) => ({
      ...s,
      packages: (s.service_packages || []).filter((p) => p.is_active),
    }));

    const depts = (deptsRes.data || []) as Department[];

    setConfigured(true);
    setOrganization(orgRecord as Organization);
    setSettings((settingsRes.data as OrganizationSettings | null) || null);
    setServices(resolveServicesWithClient(normalizedServices));
    setDepartments(depts);
    setEvents((eventsRes.data || []) as EventRecord[]);
    setMedia(resolveMediaWithClient((mediaRes.data || []) as MediaAsset[]));
    setAnnouncements((annRes.data || []) as AnnouncementRecord[]);
    setMetrics((prev) => ({
      ...prev,
      departmentsCount: depts.length,
      publishedServicesCount: normalizedServices.length,
    }));
    return true;
  }, [resolveMediaWithClient, resolveServicesWithClient]);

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

      if (bootstrapRes.configured) {
        setConfigured(true);
        if (bootstrapRes.organization) setOrganization(bootstrapRes.organization);
        setSettings(bootstrapRes.settings);
        setServices(resolveServicesWithClient(bootstrapRes.services || []));
        setDepartments(bootstrapRes.departments || []);
        setEvents(bootstrapRes.events || []);
        setMedia(resolveMediaWithClient(bootstrapRes.media || []));
        setAnnouncements(bootstrapRes.announcements || []);
        setMetrics(
          bootstrapRes.metrics || {
            activeMembers: 0,
            departmentsCount: 0,
            publishedServicesCount: 0,
            completedPerformancesCount: 0,
          }
        );
      } else {
        const loadedDirect = await loadDirectPublicSupabase();
        if (!loadedDirect) {
          setConfigured(false);
          if (bootstrapRes.organization) setOrganization(bootstrapRes.organization);
        }
      }
    } catch {
      await loadDirectPublicSupabase().catch(() => false);
    } finally {
      setLoading(false);
    }
  }, [loadDirectPublicSupabase, resolveMediaWithClient, resolveServicesWithClient]);

  useEffect(() => {
    refreshPublicData();

    const supabase = getSupabaseClient();
    const channel = supabase
      ? supabase
          .channel('public-org-realtime')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
            refreshPublicData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'service_packages' }, () => {
            refreshPublicData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
            refreshPublicData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
            refreshPublicData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'media_assets' }, () => {
            refreshPublicData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'departments' }, () => {
            refreshPublicData();
          })
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'organization_settings' },
            (payload) => {
              const updatedRow = payload.new as OrganizationSettings | undefined;
              if (updatedRow && typeof updatedRow === 'object' && 'organization_id' in updatedRow) {
                setSettings(updatedRow);
              }
              void refreshPublicData();
            }
          )
          .subscribe()
      : null;

    let syncChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        syncChannel = new BroadcastChannel(PUBLIC_SYNC_CHANNEL);
        syncChannel.onmessage = () => {
          void refreshPublicData();
        };
      } catch {
        syncChannel = null;
      }
    }

    return () => {
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
      if (syncChannel) {
        syncChannel.close();
      }
    };
  }, [refreshPublicData]);

  const founders = useMemo(() => {
    const supabase = getSupabaseClient();
    const resolver = supabase
      ? (storagePath: string) =>
          supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
      : undefined;
    return extractFoundersFromSettings(settings, resolver);
  }, [settings]);

  return (
    <OrganizationContext.Provider
      value={{
        loading,
        configured,
        systemStatus,
        organization,
        settings,
        founders,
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
