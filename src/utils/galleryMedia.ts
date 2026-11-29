import type { MediaAsset } from '../types/database';

export const ORGANIZATION_MEDIA_BUCKET = 'organization-media';

export type PublicUrlResolver = (storagePath: string) => string | null | undefined;

export function isVisualMediaAsset(item: Pick<MediaAsset, 'media_type'>): boolean {
  return item.media_type === 'image' || item.media_type === 'video';
}

export function cleanStoragePath(storagePath: string): string {
  const trimmed = storagePath.trim().replace(/^\/+/, '');
  const bucketPrefix = `${ORGANIZATION_MEDIA_BUCKET}/`;
  return trimmed.startsWith(bucketPrefix) ? trimmed.slice(bucketPrefix.length) : trimmed;
}

export function resolveMediaAssetUrl(
  item: Pick<MediaAsset, 'file_url' | 'storage_path'>,
  getPublicUrl?: PublicUrlResolver
): string | null {
  const rawUrl = item.file_url?.trim();
  if (rawUrl) {
    if (
      rawUrl.startsWith('https://') ||
      rawUrl.startsWith('http://') ||
      rawUrl.startsWith('/') ||
      rawUrl.startsWith('data:')
    ) {
      return rawUrl;
    }
    if (getPublicUrl) {
      const resolvedFromRelative = getPublicUrl(cleanStoragePath(rawUrl))?.trim();
      if (resolvedFromRelative) return resolvedFromRelative;
    }
  }

  const rawStoragePath = item.storage_path?.trim();
  if (rawStoragePath && getPublicUrl) {
    const resolved = getPublicUrl(cleanStoragePath(rawStoragePath))?.trim();
    if (resolved) return resolved;
  }

  return null;
}

export function normalizeMediaAssets(
  items: MediaAsset[],
  getPublicUrl?: PublicUrlResolver
): MediaAsset[] {
  return items.map((item) => ({
    ...item,
    file_url: resolveMediaAssetUrl(item, getPublicUrl),
  }));
}

export function getGalleryCategories(items: MediaAsset[]): string[] {
  const visual = items.filter(isVisualMediaAsset);
  const categories = Array.from(
    new Set(visual.map((m) => m.category.trim()).filter(Boolean))
  );
  return ['All', ...categories];
}

export function filterGalleryMedia(items: MediaAsset[], activeCategory: string): MediaAsset[] {
  const visual = items.filter(isVisualMediaAsset);
  if (!activeCategory || activeCategory === 'All') {
    return visual;
  }
  return visual.filter((item) => item.category.trim() === activeCategory.trim());
}

export const ALLOWED_GALLERY_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_GALLERY_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export const MAX_GALLERY_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_GALLERY_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export interface GalleryFileValidationResult {
  valid: boolean;
  mediaType?: 'image' | 'video';
  error?: string;
}

export function validateGalleryUploadFile(file: {
  type: string;
  size: number;
  name?: string;
}): GalleryFileValidationResult {
  const mime = (file.type || '').toLowerCase().trim();
  const isImage = (ALLOWED_GALLERY_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
  const isVideo = (ALLOWED_GALLERY_VIDEO_MIME_TYPES as readonly string[]).includes(mime);

  if (!isImage && !isVideo) {
    return {
      valid: false,
      error: 'Unsupported file format. Upload JPG, PNG, WEBP images or MP4, WEBM, MOV videos.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected media file is empty.',
    };
  }

  if (isImage && file.size > MAX_GALLERY_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 10 MB upload limit.',
    };
  }

  if (isVideo && file.size > MAX_GALLERY_VIDEO_BYTES) {
    return {
      valid: false,
      error: 'Video exceeds the 50 MB upload limit.',
    };
  }

  return { valid: true, mediaType: isImage ? 'image' : 'video' };
}

export function buildGalleryStoragePath(
  organizationId: string,
  fileName: string,
  timestamp = Date.now()
): string {
  const safeOrg = organizationId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
  return `gallery/${safeOrg}/${timestamp}-${safeName || 'media'}`;
}

export interface GalleryStudioStats {
  totalItems: number;
  publishedCount: number;
  visualCount: number;
  storiesCount: number;
}

export function computeGalleryStudioStats(items: MediaAsset[]): GalleryStudioStats {
  let publishedCount = 0;
  let visualCount = 0;
  let storiesCount = 0;

  for (const item of items) {
    if (item.is_published) publishedCount += 1;
    if (item.media_type === 'image' || item.media_type === 'video') visualCount += 1;
    else storiesCount += 1;
  }

  return {
    totalItems: items.length,
    publishedCount,
    visualCount,
    storiesCount,
  };
}

export type AdminGalleryStatusFilter = 'all' | 'published' | 'draft';

export function filterAdminGalleryItems(
  items: MediaAsset[],
  opts: {
    status: AdminGalleryStatusFilter;
    category: string;
    searchQuery: string;
  }
): MediaAsset[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (opts.status === 'published' && !item.is_published) return false;
    if (opts.status === 'draft' && item.is_published) return false;
    if (opts.category && opts.category !== 'All' && item.category !== opts.category) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q)
    );
  });
}
