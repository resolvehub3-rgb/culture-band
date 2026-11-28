/**
 * Integer-pesewa monetary utilities to avoid IEEE-754 floating-point drift.
 * 1 GHS = 100 pesewas.
 */

export function parseGHSToPesewas(ghsInput: string | number): number {
  const cleaned = typeof ghsInput === 'number'
    ? ghsInput.toFixed(2)
    : String(ghsInput).replace(/[^0-9.-]/g, '').trim();

  if (!cleaned || cleaned === '-' || cleaned === '.') {
    throw new Error('Invalid currency amount');
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Currency amount must be a non-negative finite number');
  }

  return Math.round(parsed * 100);
}

export function formatPesewasToGHS(pesewas: number, includeCurrency = true): string {
  const safe = Number.isFinite(pesewas) ? Math.round(pesewas) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const formattedWhole = whole.toLocaleString('en-US');
  const sign = negative ? '-' : '';
  return includeCurrency
    ? `${sign}GHS ${formattedWhole}.${frac}`
    : `${sign}${formattedWhole}.${frac}`;
}

export function formatPesewasForMoolre(pesewas: number): string {
  if (!Number.isInteger(pesewas) || pesewas <= 0) {
    throw new Error('Payment amount must be a positive integer in pesewas');
  }
  const whole = Math.floor(pesewas / 100);
  const frac = String(pesewas % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export interface FinancialSummary {
  verifiedRevenuePesewas: number;
  duesAndContributionsPesewas: number;
  totalInflowPesewas: number;
  totalOutflowPesewas: number;
  netBalancePesewas: number;
}

export function summarizeFinancialTransactions(
  transactions: Array<{
    transaction_type: string;
    direction: 'inflow' | 'outflow';
    amount_pesewas: number;
  }>
): FinancialSummary {
  let verifiedRevenuePesewas = 0;
  let duesAndContributionsPesewas = 0;
  let totalInflowPesewas = 0;
  let totalOutflowPesewas = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Math.round(tx.amount_pesewas || 0));
    if (tx.direction === 'inflow') {
      totalInflowPesewas += amt;
      if (tx.transaction_type === 'booking_revenue') {
        verifiedRevenuePesewas += amt;
      } else if (tx.transaction_type === 'dues' || tx.transaction_type === 'contribution' || tx.transaction_type === 'donation') {
        duesAndContributionsPesewas += amt;
      }
    } else {
      totalOutflowPesewas += amt;
    }
  }

  return {
    verifiedRevenuePesewas,
    duesAndContributionsPesewas,
    totalInflowPesewas,
    totalOutflowPesewas,
    netBalancePesewas: totalInflowPesewas - totalOutflowPesewas,
  };
}
