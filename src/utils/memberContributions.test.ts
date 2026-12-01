import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMemberPaymentExternalRef,
  inferGhanaMomoNetwork,
  mergeMemberLedgerRows,
  normalizeMoolreNetwork,
  validateMemberPaymentInput,
} from './memberContributions';

test('inferGhanaMomoNetwork detects MTN, Telecel, and AT prefixes', () => {
  assert.equal(inferGhanaMomoNetwork('0241234567'), 'MTN');
  assert.equal(inferGhanaMomoNetwork('+233591234567'), 'MTN');
  assert.equal(inferGhanaMomoNetwork('0201234567'), 'TELECEL');
  assert.equal(inferGhanaMomoNetwork('0501234567'), 'TELECEL');
  assert.equal(inferGhanaMomoNetwork('0271234567'), 'AT');
  assert.equal(inferGhanaMomoNetwork('invalid'), null);
});

test('normalizeMoolreNetwork maps legacy Vodafone and AirtelTigo codes to Moolre API values', () => {
  assert.equal(normalizeMoolreNetwork('VODAFONE'), 'TELECEL');
  assert.equal(normalizeMoolreNetwork('telecel'), 'TELECEL');
  assert.equal(normalizeMoolreNetwork('AIRTELTIGO'), 'AT');
  assert.equal(normalizeMoolreNetwork('at'), 'AT');
  assert.equal(normalizeMoolreNetwork('MTN'), 'MTN');
});

test('validateMemberPaymentInput rejects invalid amounts and phone numbers', () => {
  const lowAmount = validateMemberPaymentInput({
    purpose: 'contribution',
    amountGHS: '0.50',
    payerPhone: '0241234567',
  });
  assert.equal(lowAmount.valid, false);

  const badPhone = validateMemberPaymentInput({
    purpose: 'contribution',
    amountGHS: '25',
    payerPhone: '12345',
  });
  assert.equal(badPhone.valid, false);
});

test('validateMemberPaymentInput normalizes valid MoMo contribution and dues payloads', () => {
  const contrib = validateMemberPaymentInput({
    purpose: 'contribution',
    amountGHS: '50.5',
    payerPhone: '+233201234567',
    contributionType: 'welfare',
    notes: 'Uniform fund',
  });
  assert.equal(contrib.valid, true);
  if (contrib.valid) {
    assert.equal(contrib.data.amountPesewas, 5050);
    assert.equal(contrib.data.payerPhoneLocal, '0201234567');
    assert.equal(contrib.data.channel, 'TELECEL');
    assert.equal(contrib.data.contributionType, 'welfare');
    assert.equal(contrib.data.notes, 'Uniform fund');
  }

  const dues = validateMemberPaymentInput(
    {
      purpose: 'dues',
      amountGHS: 20,
      payerPhone: '0241234567',
    },
    new Date('2026-12-01T10:00:00Z')
  );
  assert.equal(dues.valid, true);
  if (dues.valid) {
    assert.equal(dues.data.purpose, 'dues');
    assert.equal(dues.data.purposeLabel, 'December 2026');
    assert.equal(dues.data.channel, 'MTN');
  }
});

test('buildMemberPaymentExternalRef formats clean uppercase reference', () => {
  assert.equal(buildMemberPaymentExternalRef('EBB-0042', 'a9f1c2'), 'MEM-EBB0042-A9F1C2');
});

test('mergeMemberLedgerRows merges, sorts newest-first, and sums pesewas accurately', () => {
  const result = mergeMemberLedgerRows(
    [
      {
        id: 'd1',
        period_label: 'November 2026',
        amount_pesewas: 2000,
        status: 'paid',
        paid_date: '2026-11-05',
        receipt_number: 'MOO-100',
        notes: null,
        created_at: '2026-11-05T10:00:00Z',
      },
    ],
    [
      {
        id: 'c1',
        contributor_name: 'Kofi',
        contribution_type: 'welfare',
        amount_pesewas: 5000,
        contribution_date: '2026-12-01',
        receipt_number: 'MOO-200',
        notes: 'Drum repair',
        created_at: '2026-12-01T08:00:00Z',
      },
    ]
  );

  assert.equal(result.summary.totalPesewas, 7000);
  assert.equal(result.summary.duesPesewas, 2000);
  assert.equal(result.summary.contributionsPesewas, 5000);
  assert.equal(result.summary.totalCount, 2);
  assert.equal(result.items[0].id, 'contrib-c1');
  assert.equal(result.items[1].id, 'dues-d1');
});
