import test from 'node:test';
import assert from 'node:assert/strict';
import {
  interpretMoolrePaymentOutcome,
  normalizeGhanaPhone,
  validateBookingDraft,
} from './bookingValidation';

test('normalizeGhanaPhone converts local and international formats accurately', () => {
  assert.deepEqual(normalizeGhanaPhone('0241234567'), {
    e164: '+233241234567',
    local: '0241234567',
  });
  assert.deepEqual(normalizeGhanaPhone('+233 55 987 6543'), {
    e164: '+233559876543',
    local: '0559876543',
  });
  assert.equal(normalizeGhanaPhone('12345'), null);
});

test('validateBookingDraft enforces required fields and lead days', () => {
  const ref = new Date('2026-11-27T10:00:00Z');
  const invalid = validateBookingDraft(
    {
      customerName: '',
      customerPhone: 'abc',
      eventType: '',
      serviceId: '',
      eventDate: '2026-11-28',
      eventTime: '',
      venue: '',
      townCity: '',
    },
    { minLeadDays: 3, referenceDate: ref }
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.customerPhone);
  assert.ok(invalid.errors.eventDate);

  const valid = validateBookingDraft(
    {
      customerName: 'Kwame Mensah',
      customerPhone: '0244123456',
      eventType: 'Traditional Wedding',
      serviceId: 'srv-1',
      eventDate: '2026-12-05',
      eventTime: '14:00',
      venue: 'Ho Jubilee Park',
      townCity: 'Ho',
    },
    { minLeadDays: 3, referenceDate: ref }
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.normalizedPhone, '+233244123456');
});

test('interpretMoolrePaymentOutcome verifies P01 and rejects underpayment', () => {
  const ok = interpretMoolrePaymentOutcome(
    {
      status: 1,
      code: 'P01',
      data: { txstatus: 1, amount: '150.00', value: '150.00' },
    },
    15000
  );
  assert.equal(ok.outcome, 'paid');

  const underpaid = interpretMoolrePaymentOutcome(
    {
      status: 1,
      code: 'P01',
      data: { txstatus: 1, amount: '50.00', value: '50.00' },
    },
    15000
  );
  assert.equal(underpaid.outcome, 'failed');

  const failed = interpretMoolrePaymentOutcome(
    {
      status: 0,
      code: 'P02',
      data: { txstatus: 2, reason: 'Insufficient funds' },
    },
    15000
  );
  assert.equal(failed.outcome, 'failed');
  assert.equal(failed.reason, 'Insufficient funds');
});
