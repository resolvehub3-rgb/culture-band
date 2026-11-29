import type { ServiceRecord } from '../types/database';
import { ORGANIZATION_MEDIA_BUCKET } from './galleryMedia';

export const ALLOWED_SERVICE_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_SERVICE_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

export interface ServiceImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateServiceImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): ServiceImageValidationResult {
  const mime = (file.type || '').toLowerCase().trim();
  const isAllowedMime = (ALLOWED_SERVICE_IMAGE_MIME_TYPES as readonly string[]).includes(mime);

  if (!isAllowedMime) {
    return {
      valid: false,
      error: 'Please choose a JPG, PNG, or WEBP image file for the service cover.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file is empty.',
    };
  }

  if (file.size > MAX_SERVICE_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image file exceeds the 8 MB upload limit. Please optimize or resize it first.',
    };
  }

  return { valid: true };
}

export function buildServiceStoragePath(
  organizationId: string,
  fileName: string,
  timestamp = Date.now()
): string {
  const safeOrg = organizationId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
  return `services/${safeOrg}/${timestamp}-${safeName || 'cover.jpg'}`;
}

export function extractOrganizationMediaPath(
  publicUrl: string | null | undefined
): string | null {
  if (!publicUrl) return null;
  const marker = `/object/public/${ORGANIZATION_MEDIA_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const extracted = publicUrl.slice(idx + marker.length).split('?')[0].trim();
  return extracted || null;
}

export function formatImageFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface ServiceStudioStats {
  totalServices: number;
  publishedCount: number;
  withCoverCount: number;
  activePackagesCount: number;
}

export function computeServiceStudioStats(services: ServiceRecord[]): ServiceStudioStats {
  let publishedCount = 0;
  let withCoverCount = 0;
  let activePackagesCount = 0;

  for (const srv of services) {
    if (srv.status === 'published') publishedCount += 1;
    if (srv.cover_image_url && srv.cover_image_url.trim().length > 0) withCoverCount += 1;
    const activePkgs = (srv.packages || []).filter((p) => p.is_active !== false);
    activePackagesCount += activePkgs.length;
  }

  return {
    totalServices: services.length,
    publishedCount,
    withCoverCount,
    activePackagesCount,
  };
}

export type ServiceStatusFilter = 'all' | 'published' | 'draft' | 'unpublished';

export function filterServicesStudio(
  services: ServiceRecord[],
  statusFilter: ServiceStatusFilter,
  searchQuery: string
): ServiceRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return services.filter((srv) => {
    const matchesStatus = statusFilter === 'all' || srv.status === statusFilter;
    if (!matchesStatus) return false;
    if (!q) return true;
    return (
      srv.name.toLowerCase().includes(q) ||
      srv.category.toLowerCase().includes(q) ||
      srv.description.toLowerCase().includes(q)
    );
  });
}
