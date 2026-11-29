import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaAsset } from '../types/database';
import {
  buildGalleryStoragePath,
  cleanStoragePath,
  computeGalleryStudioStats,
  filterAdminGalleryItems,
  filterGalleryMedia,
  getGalleryCategories,
  MAX_GALLERY_IMAGE_BYTES,
  MAX_GALLERY_VIDEO_BYTES,
  normalizeMediaAssets,
  resolveMediaAssetUrl,
  validateGalleryUploadFile,
} from './galleryMedia';

const baseItem: MediaAsset = {
  id: 'asset-1',
  organization_id: 'org-1',
  title: 'Borborbor Festival Highlight',
  description: 'Live drumming and procession',
  category: 'Cultural Dance',
  media_type: 'image',
  file_url: null,
  storage_path: null,
  story_content: null,
  is_published: true,
  created_at: '2026-01-01T00:00:00Z',
};

test('cleanStoragePath strips leading slashes and bucket prefix', () => {
  assert.equal(
    cleanStoragePath('/organization-media/org-1/photo.jpg'),
    'org-1/photo.jpg'
  );
  assert.equal(cleanStoragePath('org-1/photo.jpg'), 'org-1/photo.jpg');
});

test('resolveMediaAssetUrl prioritizes valid direct URLs and resolves storage_path via Supabase resolver', () => {
  assert.equal(
    resolveMediaAssetUrl(
      {
        file_url: 'https://project.supabase.co/storage/v1/object/public/organization-media/org-1/a.jpg',
        storage_path: 'org-1/a.jpg',
      },
      (p) => `https://cdn.example/${p}`
    ),
    'https://project.supabase.co/storage/v1/object/public/organization-media/org-1/a.jpg'
  );

  assert.equal(
    resolveMediaAssetUrl(
      { file_url: null, storage_path: 'organization-media/org-1/video.mp4' },
      (p) => `https://project.supabase.co/storage/v1/object/public/organization-media/${p}`
    ),
    'https://project.supabase.co/storage/v1/object/public/organization-media/org-1/video.mp4'
  );

  assert.equal(
    resolveMediaAssetUrl(
      { file_url: 'org-1/relative-only.jpg', storage_path: null },
      (p) => `https://project.supabase.co/storage/v1/object/public/organization-media/${p}`
    ),
    'https://project.supabase.co/storage/v1/object/public/organization-media/org-1/relative-only.jpg'
  );

  assert.equal(resolveMediaAssetUrl({ file_url: null, storage_path: null }), null);
});

test('getGalleryCategories & filterGalleryMedia ignore non-visual story/document items', () => {
  const items: MediaAsset[] = [
    { ...baseItem, id: '1', category: 'Cultural Dance', media_type: 'image' },
    { ...baseItem, id: '2', category: 'Drumming', media_type: 'video' },
    { ...baseItem, id: '3', category: 'Oral History', media_type: 'story' },
    { ...baseItem, id: '4', category: 'Cultural Dance', media_type: 'image' },
  ];

  assert.deepEqual(getGalleryCategories(items), ['All', 'Cultural Dance', 'Drumming']);
  assert.equal(filterGalleryMedia(items, 'All').length, 3);
  assert.deepEqual(
    filterGalleryMedia(items, 'Drumming').map((i) => i.id),
    ['2']
  );
});

test('normalizeMediaAssets populates resolved Supabase Storage URLs', () => {
  const normalized = normalizeMediaAssets(
    [{ ...baseItem, storage_path: 'org-1/hero.png', file_url: null }],
    (path) => `https://example.supabase.co/storage/v1/object/public/organization-media/${path}`
  );
  assert.equal(
    normalized[0].file_url,
    'https://example.supabase.co/storage/v1/object/public/organization-media/org-1/hero.png'
  );
});

test('validateGalleryUploadFile validates image/video formats and size limits', () => {
  assert.deepEqual(
    validateGalleryUploadFile({ type: 'image/png', size: 1024 * 500 }),
    { valid: true, mediaType: 'image' }
  );
  assert.deepEqual(
    validateGalleryUploadFile({ type: 'video/mp4', size: 1024 * 1024 * 10 }),
    { valid: true, mediaType: 'video' }
  );
  assert.equal(
    validateGalleryUploadFile({ type: 'application/pdf', size: 500 }).valid,
    false
  );
  assert.equal(
    validateGalleryUploadFile({ type: 'image/jpeg', size: MAX_GALLERY_IMAGE_BYTES + 1 }).valid,
    false
  );
  assert.equal(
    validateGalleryUploadFile({ type: 'video/mp4', size: MAX_GALLERY_VIDEO_BYTES + 1 }).valid,
    false
  );
});

test('buildGalleryStoragePath, computeGalleryStudioStats, and filterAdminGalleryItems work accurately', () => {
  assert.equal(
    buildGalleryStoragePath('org-9', 'Festival Clip (Final).mp4', 1700000000000),
    'gallery/org-9/1700000000000-Festival_Clip_Final_.mp4'
  );

  const items: MediaAsset[] = [
    { ...baseItem, id: '1', is_published: true, media_type: 'image', category: 'Drumming' },
    { ...baseItem, id: '2', is_published: false, media_type: 'video', category: 'Cultural Dance' },
    { ...baseItem, id: '3', is_published: true, media_type: 'story', category: 'Cultural Story' },
  ];

  assert.deepEqual(computeGalleryStudioStats(items), {
    totalItems: 3,
    publishedCount: 2,
    visualCount: 2,
    storiesCount: 1,
  });

  assert.deepEqual(
    filterAdminGalleryItems(items, { status: 'published', category: 'All', searchQuery: 'festival' }).map(
      (i) => i.id
    ),
    ['1', '3']
  );
  assert.deepEqual(
    filterAdminGalleryItems(items, { status: 'draft', category: 'Cultural Dance', searchQuery: '' }).map(
      (i) => i.id
    ),
    ['2']
  );
});
