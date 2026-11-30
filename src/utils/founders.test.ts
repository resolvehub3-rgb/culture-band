import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFounderStoragePath,
  extractFoundersFromSettings,
  getFounderInitials,
  mergeFoundersIntoSocialLinks,
  validateFounderInput,
  validateFounderPhotoFile,
} from './founders';

test('extractFoundersFromSettings reads founders from social_links, sorts by display_order, and resolves storage paths', () => {
  const founders = extractFoundersFromSettings(
    {
      social_links: {
        facebook: 'https://facebook.com/efadzinam',
        founders: [
          {
            id: 'f-2',
            name: 'Mama Akofa Agbo',
            role_title: 'Co-Founder & Lead Choreographer',
            photo_url: null,
            storage_path: 'founders/org1/akofa.jpg',
            bio: 'Guided traditional Borborbor choreography.',
            quote: null,
            founded_year: '2012',
            display_order: 2,
          },
          {
            id: 'f-1',
            name: 'Togbe Kofi Mensah',
            role_title: 'Founder & Master Drummer',
            photo_url: 'https://cdn.example.com/togbe.jpg',
            storage_path: 'founders/org1/togbe.jpg',
            bio: 'Established the ensemble.',
            quote: 'Rhythm unites the village.',
            founded_year: '2012',
            display_order: 1,
          },
        ],
      },
    },
    (path) => `https://proj.supabase.co/storage/v1/object/public/organization-media/${path}`
  );

  assert.equal(founders.length, 2);
  assert.equal(founders[0].name, 'Togbe Kofi Mensah');
  assert.equal(founders[0].photo_url, 'https://cdn.example.com/togbe.jpg');
  assert.equal(founders[1].name, 'Mama Akofa Agbo');
  assert.equal(
    founders[1].photo_url,
    'https://proj.supabase.co/storage/v1/object/public/organization-media/founders/org1/akofa.jpg'
  );
});

test('mergeFoundersIntoSocialLinks preserves existing social URLs and normalizes display_order', () => {
  const merged = mergeFoundersIntoSocialLinks(
    {
      facebook: 'https://facebook.com/efadzinam',
      instagram: 'https://instagram.com/efadzinam',
    },
    [
      {
        id: 'f-b',
        name: 'Founder B',
        role_title: 'Co-Founder',
        photo_url: null,
        storage_path: null,
        bio: null,
        quote: null,
        founded_year: '2014',
        display_order: 5,
      },
      {
        id: 'f-a',
        name: 'Founder A',
        role_title: 'Founder',
        photo_url: null,
        storage_path: null,
        bio: null,
        quote: null,
        founded_year: '2012',
        display_order: 1,
      },
    ]
  );

  assert.equal(merged.facebook, 'https://facebook.com/efadzinam');
  assert.equal(merged.instagram, 'https://instagram.com/efadzinam');
  const saved = merged.founders as Array<{ id: string; display_order: number }>;
  assert.equal(saved.length, 2);
  assert.equal(saved[0].id, 'f-a');
  assert.equal(saved[0].display_order, 1);
  assert.equal(saved[1].id, 'f-b');
  assert.equal(saved[1].display_order, 2);
});

test('validateFounderPhotoFile & validateFounderInput enforce valid formats and required fields', () => {
  assert.equal(
    validateFounderPhotoFile({ type: 'image/jpeg', size: 500_000, name: 'portrait.jpg' }).valid,
    true
  );
  assert.equal(
    validateFounderPhotoFile({ type: 'application/pdf', size: 1000, name: 'doc.pdf' }).valid,
    false
  );
  assert.equal(
    validateFounderPhotoFile({ type: 'image/png', size: 12 * 1024 * 1024, name: 'huge.png' }).valid,
    false
  );

  assert.equal(validateFounderInput({ name: '', roleTitle: 'Founder' }).valid, false);
  assert.equal(validateFounderInput({ name: 'Togbe', roleTitle: '' }).valid, false);
  assert.equal(validateFounderInput({ name: 'Togbe', roleTitle: 'Founder' }).valid, true);
});

test('buildFounderStoragePath & getFounderInitials format paths and initials cleanly', () => {
  assert.equal(
    buildFounderStoragePath('org-123', 'Elder Photo 1.png', 1700000),
    'founders/org-123/1700000-Elder_Photo_1.png'
  );
  assert.equal(getFounderInitials('Togbe Kofi Mensah'), 'TM');
  assert.equal(getFounderInitials('Amenuveve'), 'AM');
});
