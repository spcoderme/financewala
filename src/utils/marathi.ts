import { Timestamp } from 'firebase/firestore';
import { PlanType } from '../types';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => DEVANAGARI_DIGITS[Number(digit)] ?? digit);
}

export function formatNumberMr(amount: number): string {
  const safe = Math.round(Math.abs(Number.isFinite(amount) ? amount : 0));
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(safe);
  const sign = amount < 0 ? '-' : '';
  return `${sign}${toDevanagariDigits(formatted)}`;
}

export function formatRupeeMr(amount: number, hidden = false): string {
  if (hidden) return '₹•••••';
  return `₹${formatNumberMr(amount)}`;
}

const MARATHI_DAYS = [
  'रविवार',
  'सोमवार',
  'मंगळवार',
  'बुधवार',
  'गुरुवार',
  'शुक्रवार',
  'शनिवार',
];

const MARATHI_MONTHS = [
  'जानेवारी',
  'फेब्रुवारी',
  'मार्च',
  'एप्रिल',
  'मे',
  'जून',
  'जुलै',
  'ऑगस्ट',
  'सप्टेंबर',
  'ऑक्टोबर',
  'नोव्हेंबर',
  'डिसेंबर',
];

export function formatMarathiDate(date: Date = new Date()): string {
  const dayName = MARATHI_DAYS[date.getDay()];
  const dayNum = toDevanagariDigits(date.getDate());
  const monthName = MARATHI_MONTHS[date.getMonth()];
  const yearNum = toDevanagariDigits(date.getFullYear());
  return `${dayName}, ${dayNum} ${monthName} ${yearNum}`;
}

export function formatShortMarathiDate(date: Date): string {
  const dayNum = toDevanagariDigits(date.getDate());
  const monthName = MARATHI_MONTHS[date.getMonth()];
  const yearNum = toDevanagariDigits(date.getFullYear());
  return `${dayNum} ${monthName} ${yearNum}`;
}

export function formatTimestampMr(ts?: Timestamp): string {
  if (!ts) return '—';
  return formatShortMarathiDate(ts.toDate());
}

export function getMarathiMonthName(date: Date = new Date()): string {
  return MARATHI_MONTHS[date.getMonth()];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'ग';
  if (parts.length === 1) return parts[0].charAt(0);
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`;
}

export function getPlanLabelMr(plan: PlanType): string {
  switch (plan) {
    case 'trial_14':
      return 'मोफत चाचणी (१४ दिवस)';
    case 'monthly':
      return 'मासिक प्लॅन';
    case 'yearly':
      return 'वार्षिक प्लॅन';
    default:
      return plan;
  }
}

export function getPlanDurationDays(plan: PlanType): number {
  if (plan === 'trial_14') return 14;
  if (plan === 'monthly') return 30;
  return 365;
}

export function getDaysRemaining(expiresAt?: Timestamp): number {
  if (!expiresAt) return 0;
  const diffMs = expiresAt.toDate().getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function isTenantExpired(expiresAt?: Timestamp): boolean {
  if (!expiresAt) return true;
  return expiresAt.toDate().getTime() <= Date.now();
}

export function buildWhatsAppReminderUrl(params: {
  financeName: string;
  ownerName: string;
  ownerMobile: string;
  customerMobile: string;
  customerName: string;
  installmentAmount: number;
  remainingAmount: number;
  overdueDays: number;
}): string {
  const cleanPhone = params.customerMobile.replace(/\D/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const dueLine =
    params.overdueDays > 0
      ? `आपला हप्ता ${toDevanagariDigits(params.overdueDays)} दिवसांपासून थकित आहे.`
      : `आजचा हप्ता देय आहे.`;
  const message =
    `नमस्कार ${params.customerName},\n\n` +
    `${params.financeName} कडून आठवण:\n` +
    `${dueLine}\n` +
    `हप्त्याची रक्कम: ₹${formatNumberMr(params.installmentAmount)}\n` +
    `एकूण बाकी: ₹${formatNumberMr(params.remainingAmount)}\n\n` +
    `कृपया लवकरात लवकर हप्ता जमा करावा.\n` +
    `धन्यवाद!\n` +
    `- ${params.ownerName} (${toDevanagariDigits(params.ownerMobile)})`;

  return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppReceiptUrl(params: {
  financeName: string;
  ownerName: string;
  ownerMobile: string;
  customerMobile: string;
  customerName: string;
  paidToday: number;
  totalPaid: number;
  remainingAmount: number;
}): string {
  const cleanPhone = params.customerMobile.replace(/\D/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const message =
    `नमस्कार ${params.customerName},\n\n` +
    `${params.financeName} — हप्ता पावती\n` +
    `तारीख: ${formatMarathiDate()}\n` +
    `आज जमा: ₹${formatNumberMr(params.paidToday)}\n` +
    `एकूण जमा: ₹${formatNumberMr(params.totalPaid)}\n` +
    `एकूण बाकी: ₹${formatNumberMr(params.remainingAmount)}\n\n` +
    `धन्यवाद!\n` +
    `- ${params.ownerName} (${toDevanagariDigits(params.ownerMobile)})`;

  return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(message)}`;
}
