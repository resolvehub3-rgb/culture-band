import type { FounderProfile, OrganizationSettings } from '../types/database';
import { resolveMediaAssetUrl, type PublicUrlResolver } from './galleryMedia';
import { ALLOWED_SERVICE_IMAGE_MIME_TYPES, MAX_SERVICE_IMAGE_BYTES } from './serviceMedia';

export const ALLOWED_FOUNDER_IMAGE_MIME_TYPES = ALLOWED_SERVICE_IMAGE_MIME_TYPES;
export const MAX_FOUNDER_IMAGE_BYTES = MAX_SERVICE_IMAGE_BYTES;

export function validateFounderPhotoFile(file: {
  type: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase().trim();
  const isAllowed = (ALLOWED_FOUNDER_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
  if (!isAllowed) {
    return {
      valid: false,
      error: 'Please select a JPG, PNG, or WEBP portrait photo.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file is empty.',
    };
  }
  if (file.size > MAX_FOUNDER_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Portrait photo exceeds the 8 MB upload limit.',
    };
  }
  return { valid: true };
}

export function buildFounderStoragePath(
  organizationId: string,
  fileName: string,
  timestamp = Date.now()
): string {
  const safeOrg = organizationId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
  return `founders/${safeOrg}/${timestamp}-${safeName || 'portrait.jpg'}`;
}

export function validateFounderInput(input: {
  name: string;
  roleTitle: string;
}): { valid: boolean; error?: string } {
  if (!input.name.trim()) {
    return { valid: false, error: 'Founder full name is required.' };
  }
  if (!input.roleTitle.trim()) {
    return { valid: false, error: 'Founder title or role is required.' };
  }
  return { valid: true };
}

function normalizeFounderRecord(
  raw: unknown,
  index: number,
  getPublicUrl?: PublicUrlResolver
): FounderProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) return null;

  const roleTitle =
    typeof obj.role_title === 'string' && obj.role_title.trim()
      ? obj.role_title.trim()
      : 'Founder';
  const rawPhotoUrl = typeof obj.photo_url === 'string' ? obj.photo_url.trim() : null;
  const rawStoragePath =
    typeof obj.storage_path === 'string' ? obj.storage_path.trim() : null;
  const resolvedPhotoUrl = resolveMediaAssetUrl(
    { file_url: rawPhotoUrl, storage_path: rawStoragePath },
    getPublicUrl
  );

  const parsedOrder =
    typeof obj.display_order === 'number' && Number.isFinite(obj.display_order)
      ? obj.display_order
      : index + 1;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `founder-${index + 1}`,
    name,
    role_title: roleTitle,
    photo_url: resolvedPhotoUrl,
    storage_path: rawStoragePath || null,
    bio: typeof obj.bio === 'string' && obj.bio.trim() ? obj.bio.trim() : null,
    quote: typeof obj.quote === 'string' && obj.quote.trim() ? obj.quote.trim() : null,
    founded_year:
      typeof obj.founded_year === 'string' && obj.founded_year.trim()
        ? obj.founded_year.trim()
        : null,
    display_order: parsedOrder,
  };
}

export function extractFoundersFromSettings(
  settings: Pick<OrganizationSettings, 'social_links' | 'founders'> | null | undefined,
  getPublicUrl?: PublicUrlResolver
): FounderProfile[] {
  if (!settings) return [];

  const directList = Array.isArray(settings.founders) ? settings.founders : null;
  const socialFounders =
    settings.social_links &&
    typeof settings.social_links === 'object' &&
    Array.isArray((settings.social_links as Record<string, unknown>).founders)
      ? ((settings.social_links as Record<string, unknown>).founders as unknown[])
      : null;

  const sourceList = directList && directList.length > 0 ? directList : socialFounders || [];

  return sourceList
    .map((entry, idx) => normalizeFounderRecord(entry, idx, getPublicUrl))
    .filter((item): item is FounderProfile => item !== null)
    .sort((a, b) => a.display_order - b.display_order);
}

export function mergeFoundersIntoSocialLinks(
  existingSocialLinks: Record<string, unknown> | null | undefined,
  founders: FounderProfile[]
): Record<string, unknown> {
  const base =
    existingSocialLinks && typeof existingSocialLinks === 'object'
      ? { ...existingSocialLinks }
      : {};
  const sorted = [...founders]
    .sort((a, b) => a.display_order - b.display_order)
    .map((f, idx) => ({
      ...f,
      display_order: idx + 1,
    }));
  return {
    ...base,
    founders: sorted,
  };
}

export function getFounderInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
