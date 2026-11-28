import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPesewasForMoolre,
  formatPesewasToGHS,
  parseGHSToPesewas,
  summarizeFinancialTransactions,
} from './finance';

test('parseGHSToPesewas converts decimal strings cleanly without float drift', () => {
  assert.equal(parseGHSToPesewas('19.99'), 1999);
  assert.equal(parseGHSToPesewas('2500'), 250000);
  assert.equal(parseGHSToPesewas(0.1 + 0.2), 30);
});

test('formatPesewasToGHS formats positive and negative integer amounts', () => {
  assert.equal(formatPesewasToGHS(850000), 'GHS 8,500.00');
  assert.equal(formatPesewasToGHS(1050), 'GHS 10.50');
  assert.equal(formatPesewasToGHS(-500), '-GHS 5.00');
  assert.equal(formatPesewasForMoolre(2505), '25.05');
});

test('summarizeFinancialTransactions computes real aggregates from empty and populated records', () => {
  const empty = summarizeFinancialTransactions([]);
  assert.deepEqual(empty, {
    verifiedRevenuePesewas: 0,
    duesAndContributionsPesewas: 0,
    totalInflowPesewas: 0,
    totalOutflowPesewas: 0,
    netBalancePesewas: 0,
  });

  const populated = summarizeFinancialTransactions([
    { transaction_type: 'booking_revenue', direction: 'inflow', amount_pesewas: 450000 },
    { transaction_type: 'dues', direction: 'inflow', amount_pesewas: 5000 },
    { transaction_type: 'expense', direction: 'outflow', amount_pesewas: 120000 },
  ]);
  assert.equal(populated.verifiedRevenuePesewas, 450000);
  assert.equal(populated.duesAndContributionsPesewas, 5000);
  assert.equal(populated.totalInflowPesewas, 455000);
  assert.equal(populated.totalOutflowPesewas, 120000);
  assert.equal(populated.netBalancePesewas, 335000);
});
