import test from 'node:test';
import assert from 'node:assert/strict';
import type { ServiceRecord } from '../types/database';
import {
  buildServiceStoragePath,
  computeServiceStudioStats,
  extractOrganizationMediaPath,
  filterServicesStudio,
  formatImageFileSize,
  MAX_SERVICE_IMAGE_BYTES,
  validateServiceImageFile,
} from './serviceMedia';

const sampleService: ServiceRecord = {
  id: 'srv-1',
  organization_id: 'org-1',
  name: 'Royal Wedding Borborbor Procession',
  slug: 'royal-wedding-borborbor-1024',
  category: 'Ceremonial Performance',
  description: 'Full ensemble drumming and traditional dance procession.',
  cover_image_url: null,
  base_price_pesewas: 350000,
  duration_label: '2 Hours',
  inclusions: ['Master drummers', 'Traditional dancers'],
  requirements: ['Shaded seating'],
  booking_restrictions: null,
  status: 'published',
  packages: [
    {
      id: 'pkg-1',
      organization_id: 'org-1',
      service_id: 'srv-1',
      name: 'Standard Ensemble',
      description: null,
      price_pesewas: 350000,
      additional_charge_pesewas: 0,
      additional_charge_label: null,
      duration_label: '2 Hours',
      inclusions: [],
      is_active: true,
    },
  ],
};

test('validateServiceImageFile accepts valid JPG/PNG/WEBP and rejects unsupported/oversized files', () => {
  assert.deepEqual(
    validateServiceImageFile({ type: 'image/webp', size: 512_000, name: 'cover.webp' }),
    { valid: true }
  );

  const badType = validateServiceImageFile({ type: 'application/pdf', size: 1024 });
  assert.equal(badType.valid, false);
  assert.match(badType.error || '', /JPG, PNG, or WEBP/);

  const tooBig = validateServiceImageFile({
    type: 'image/png',
    size: MAX_SERVICE_IMAGE_BYTES + 1,
  });
  assert.equal(tooBig.valid, false);
  assert.match(tooBig.error || '', /8 MB/);

  const empty = validateServiceImageFile({ type: 'image/jpeg', size: 0 });
  assert.equal(empty.valid, false);
});

test('buildServiceStoragePath & extractOrganizationMediaPath handle Supabase Storage paths cleanly', () => {
  const path = buildServiceStoragePath('org-123', 'Festival Drum Showcase (HQ).JPG', 1700000000000);
  assert.equal(path, 'services/org-123/1700000000000-Festival_Drum_Showcase_HQ_.JPG');

  const publicUrl = `https://abcxyz.supabase.co/storage/v1/object/public/organization-media/${path}?t=123`;
  assert.equal(extractOrganizationMediaPath(publicUrl), path);
  assert.equal(extractOrganizationMediaPath('https://cdn.other.com/img.jpg'), null);
});

test('formatImageFileSize formats KB and MB consistently', () => {
  assert.equal(formatImageFileSize(256_000), '250 KB');
  assert.equal(formatImageFileSize(2_500_000), '2.4 MB');
});

test('computeServiceStudioStats & filterServicesStudio compute exact totals and filter records', () => {
  const emptyStats = computeServiceStudioStats([]);
  assert.deepEqual(emptyStats, {
    totalServices: 0,
    publishedCount: 0,
    withCoverCount: 0,
    activePackagesCount: 0,
  });

  const rows: ServiceRecord[] = [
    { ...sampleService, id: '1', status: 'published', cover_image_url: 'https://cdn/a.jpg' },
    { ...sampleService, id: '2', name: 'State Durbar Ensemble', category: 'Civic', status: 'draft', packages: [] },
  ];

  assert.deepEqual(computeServiceStudioStats(rows), {
    totalServices: 2,
    publishedCount: 1,
    withCoverCount: 1,
    activePackagesCount: 1,
  });

  assert.equal(filterServicesStudio(rows, 'published', '').length, 1);
  assert.deepEqual(
    filterServicesStudio(rows, 'all', 'durbar').map((r) => r.id),
    ['2']
  );
});
