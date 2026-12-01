import { normalizeGhanaPhone } from './bookingValidation';
import { parseGHSToPesewas } from './finance';

export type MemberPaymentPurpose = 'contribution' | 'dues';
export type ContributionCategory = 'support' | 'donation' | 'welfare' | 'special_levy';
export type CanonicalMoolreNetwork = 'MTN' | 'TELECEL' | 'AT';

export interface MemberDuesRow {
  id: string;
  period_label: string;
  amount_pesewas: number;
  status: string;
  paid_date: string | null;
  receipt_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface MemberContributionRow {
  id: string;
  contributor_name: string;
  contribution_type: string;
  amount_pesewas: number;
  contribution_date: string;
  receipt_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface MemberLedgerItem {
  id: string;
  kind: MemberPaymentPurpose;
  title: string;
  subtitle: string;
  amountPesewas: number;
  date: string;
  receiptNumber: string | null;
  status: string;
  createdAt: string;
}

export interface MemberLedgerSummary {
  totalPesewas: number;
  duesPesewas: number;
  contributionsPesewas: number;
  totalCount: number;
  duesCount: number;
  contributionsCount: number;
}

const VALID_CONTRIBUTION_CATEGORIES: ReadonlySet<ContributionCategory> = new Set([
  'support',
  'donation',
  'welfare',
  'special_levy',
]);

export function inferGhanaMomoNetwork(rawPhone: string): CanonicalMoolreNetwork | null {
  const normalized = normalizeGhanaPhone(rawPhone);
  if (!normalized) return null;
  const prefix = normalized.local.slice(0, 3);
  if (prefix === '024' || prefix === '054' || prefix === '055' || prefix === '059' || prefix === '025') {
    return 'MTN';
  }
  if (prefix === '020' || prefix === '050') {
    return 'TELECEL';
  }
  if (prefix === '026' || prefix === '027' || prefix === '056' || prefix === '057') {
    return 'AT';
  }
  return null;
}

export function normalizeMoolreNetwork(input: string | undefined | null): CanonicalMoolreNetwork {
  const upper = String(input || '').trim().toUpperCase();
  if (upper === 'VODAFONE' || upper === 'TELECEL') return 'TELECEL';
  if (upper === 'AIRTELTIGO' || upper === 'AT') return 'AT';
  return 'MTN';
}

export function formatMoolreNetworkLabel(network: CanonicalMoolreNetwork): string {
  if (network === 'TELECEL') return 'Telecel Cash';
  if (network === 'AT') return 'AT Money';
  return 'MTN MoMo';
}

export function formatContributionCategoryLabel(category: string): string {
  switch (category) {
    case 'welfare':
      return 'Welfare Fund';
    case 'special_levy':
      return 'Special Levy';
    case 'donation':
      return 'Donation';
    case 'support':
    default:
      return 'Band Support';
  }
}

export function buildMemberPaymentExternalRef(membershipCode: string, randomHex: string): string {
  const cleanCode = (membershipCode || 'MEM')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'MEM';
  const suffix = randomHex.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6) || '0001';
  return `MEM-${cleanCode}-${suffix}`;
}

export interface ValidatedMemberPaymentInput {
  purpose: MemberPaymentPurpose;
  amountPesewas: number;
  payerPhoneLocal: string;
  payerPhoneE164: string;
  channel: CanonicalMoolreNetwork;
  purposeLabel: string;
  contributionType: ContributionCategory;
  notes: string | null;
}

export function validateMemberPaymentInput(
  input: {
    purpose?: string;
    amountGHS: string | number;
    payerPhone: string;
    channel?: string;
    periodLabel?: string;
    contributionType?: string;
    notes?: string;
  },
  referenceDate: Date = new Date()
): { valid: true; data: ValidatedMemberPaymentInput } | { valid: false; error: string } {
  const purpose: MemberPaymentPurpose = input.purpose === 'dues' ? 'dues' : 'contribution';

  let amountPesewas = 0;
  try {
    amountPesewas = parseGHSToPesewas(input.amountGHS);
  } catch {
    return { valid: false, error: 'Enter a valid contribution amount in GHS.' };
  }

  if (amountPesewas < 100) {
    return { valid: false, error: 'Minimum Mobile Money payment is GHS 1.00.' };
  }
  if (amountPesewas > 5_000_000) {
    return { valid: false, error: 'Maximum single Mobile Money payment is GHS 50,000.00.' };
  }

  const normalizedPhone = normalizeGhanaPhone(input.payerPhone || '');
  if (!normalizedPhone) {
    return {
      valid: false,
      error: 'Enter a valid Ghana MoMo number (e.g. 0241234567 or +233241234567).',
    };
  }

  const inferred = inferGhanaMomoNetwork(normalizedPhone.local);
  const channel = input.channel
    ? normalizeMoolreNetwork(input.channel)
    : inferred || 'MTN';

  const defaultPeriod = referenceDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const contributionType: ContributionCategory = VALID_CONTRIBUTION_CATEGORIES.has(
    input.contributionType as ContributionCategory
  )
    ? (input.contributionType as ContributionCategory)
    : 'support';

  const cleanLabel = String(input.periodLabel || '').trim();
  const purposeLabel =
    purpose === 'dues'
      ? cleanLabel || defaultPeriod
      : cleanLabel || formatContributionCategoryLabel(contributionType);

  const cleanNotes = String(input.notes || '').trim();

  return {
    valid: true,
    data: {
      purpose,
      amountPesewas,
      payerPhoneLocal: normalizedPhone.local,
      payerPhoneE164: normalizedPhone.e164,
      channel,
      purposeLabel: purposeLabel.slice(0, 120),
      contributionType,
      notes: cleanNotes ? cleanNotes.slice(0, 280) : null,
    },
  };
}

export function mergeMemberLedgerRows(
  duesRows: MemberDuesRow[],
  contributionRows: MemberContributionRow[]
): { items: MemberLedgerItem[]; summary: MemberLedgerSummary } {
  const items: MemberLedgerItem[] = [];
  let duesPesewas = 0;
  let contributionsPesewas = 0;
  let duesCount = 0;
  let contributionsCount = 0;

  for (const row of duesRows) {
    const amt = Math.max(0, Math.round(Number(row.amount_pesewas || 0)));
    if (row.status !== 'waived') {
      duesPesewas += amt;
    }
    duesCount += 1;
    items.push({
      id: `dues-${row.id}`,
      kind: 'dues',
      title: `Dues · ${row.period_label}`,
      subtitle: row.notes || 'Monthly Membership Dues',
      amountPesewas: amt,
      date: row.paid_date || row.created_at.slice(0, 10),
      receiptNumber: row.receipt_number,
      status: row.status || 'paid',
      createdAt: row.created_at,
    });
  }

  for (const row of contributionRows) {
    const amt = Math.max(0, Math.round(Number(row.amount_pesewas || 0)));
    contributionsPesewas += amt;
    contributionsCount += 1;
    items.push({
      id: `contrib-${row.id}`,
      kind: 'contribution',
      title: formatContributionCategoryLabel(row.contribution_type),
      subtitle: row.notes || row.contributor_name || 'Member Contribution',
      amountPesewas: amt,
      date: row.contribution_date || row.created_at.slice(0, 10),
      receiptNumber: row.receipt_number,
      status: 'paid',
      createdAt: row.created_at,
    });
  }

  items.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return {
    items,
    summary: {
      totalPesewas: duesPesewas + contributionsPesewas,
      duesPesewas,
      contributionsPesewas,
      totalCount: items.length,
      duesCount,
      contributionsCount,
    },
  };
}
