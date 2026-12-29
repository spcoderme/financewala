import { SawkarLoanRecord, SawkarLoanSummary, SawkarPaymentRecord, SawkarScheduleRow } from '../types';
import {
  formatNumberMr,
  formatShortMarathiDate,
  getTodayIsoDate,
  toDevanagariDigits,
} from './marathi';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseIsoDate(dateStr: string): Date {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateMr(dateStr?: string): string {
  if (!dateStr) return '—';
  return formatShortMarathiDate(parseIsoDate(dateStr));
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

/**
 * Adds calendar months clamping day-of-month (e.g. Jan 31 + 1 month = Feb 28/29).
 */
export function addMonthsIso(dateStr: string, months: number): string {
  const base = parseIsoDate(dateStr);
  const targetYear = base.getFullYear();
  const targetMonth = base.getMonth() + months;
  const firstOfTarget = new Date(targetYear, targetMonth, 1);
  const lastDayOfTarget = new Date(
    firstOfTarget.getFullYear(),
    firstOfTarget.getMonth() + 1,
    0
  ).getDate();
  const clampedDay = Math.min(base.getDate(), lastDayOfTarget);
  return toIsoDateString(
    new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), clampedDay)
  );
}

export function computeMonthlyInterest(principal: number, monthlyRatePercent: number): number {
  if (principal <= 0 || monthlyRatePercent <= 0) return 0;
  return (principal * monthlyRatePercent) / 100;
}

export function computeDailyInterest(principal: number, monthlyRatePercent: number): number {
  return computeMonthlyInterest(principal, monthlyRatePercent) / 30;
}

/**
 * Determines principal balance in effect during a date window based on recorded principal payments.
 */
function getEffectivePrincipalAt(
  initialPrincipal: number,
  principalEvents: { paymentDate: string; principalComponent: number }[],
  dateIso: string
): number {
  let remaining = initialPrincipal;
  for (const ev of principalEvents) {
    if (ev.paymentDate <= dateIso) {
      remaining -= ev.principalComponent;
    }
  }
  return Math.max(0, remaining);
}

/**
 * Calculates exact Sawkar interest for a sub-interval [fromIso, toIso] respecting
 * any partial principal repayments that occur strictly inside the interval.
 */
function computeIntervalInterest(
  initialPrincipal: number,
  monthlyRatePercent: number,
  fromIso: string,
  toIso: string,
  isFullCalendarMonth: boolean,
  principalEvents: { paymentDate: string; principalComponent: number }[]
): { interest: number; principalBase: number } {
  const intervalDays = Math.max(0, diffDaysIso(fromIso, toIso));
  if (intervalDays === 0) {
    return { interest: 0, principalBase: initialPrincipal };
  }

  // Events strictly between fromIso and toIso
  const midEvents = principalEvents.filter(
    (ev) => ev.paymentDate > fromIso && ev.paymentDate < toIso && ev.principalComponent > 0
  );

  if (midEvents.length === 0) {
    const base = getEffectivePrincipalAt(initialPrincipal, principalEvents, fromIso);
    if (isFullCalendarMonth) {
      return {
        interest: computeMonthlyInterest(base, monthlyRatePercent),
        principalBase: base,
      };
    }
    return {
      interest: computeDailyInterest(base, monthlyRatePercent) * intervalDays,
      principalBase: base,
    };
  }

  // Split interval across principal reduction dates
  let total = 0;
  let cursor = fromIso;
  const startingBase = getEffectivePrincipalAt(initialPrincipal, principalEvents, fromIso);
  for (const ev of midEvents) {
    const segDays = Math.max(0, diffDaysIso(cursor, ev.paymentDate));
    const segBase = getEffectivePrincipalAt(initialPrincipal, principalEvents, cursor);
    total += computeDailyInterest(segBase, monthlyRatePercent) * segDays;
    cursor = ev.paymentDate;
  }
  const tailDays = Math.max(0, diffDaysIso(cursor, toIso));
  const tailBase = getEffectivePrincipalAt(initialPrincipal, principalEvents, cursor);
  total += computeDailyInterest(tailBase, monthlyRatePercent) * tailDays;

  return { interest: total, principalBase: startingBase };
}

export function calculateSawkarLoanSummary(
  loan: SawkarLoanRecord,
  payments: SawkarPaymentRecord[] = [],
  requestedAsOfDate?: string
): SawkarLoanSummary {
  const today = getTodayIsoDate();
  const effectiveAsOf =
    requestedAsOfDate ||
    (loan.status === 'completed' ? loan.closedDate || loan.lastPaymentDate || today : today);

  const asOfDate =
    diffDaysIso(loan.startDate, effectiveAsOf) < 0 ? loan.startDate : effectiveAsOf;

  const maturityDate = loan.maturityDate || addMonthsIso(loan.startDate, loan.durationMonths);
  const principalEvents = payments
    .filter((p) => p.sawkarLoanId === loan.id && p.principalComponent > 0)
    .map((p) => ({
      paymentDate: p.paymentDate,
      principalComponent: p.principalComponent,
    }))
    .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  const initialMonthlyInterest = Math.round(
    computeMonthlyInterest(loan.principalAmount, loan.monthlyRatePercent)
  );
  const initialDailyInterest = Math.round(
    computeDailyInterest(loan.principalAmount, loan.monthlyRatePercent)
  );

  const remainingPrincipal = Math.max(0, loan.principalAmount - loan.principalPaid);
  const currentMonthlyInterest = Math.round(
    computeMonthlyInterest(remainingPrincipal, loan.monthlyRatePercent)
  );
  const currentDailyInterest = Math.round(
    computeDailyInterest(remainingPrincipal, loan.monthlyRatePercent)
  );

  const totalElapsedDays = Math.max(0, diffDaysIso(loan.startDate, asOfDate));

  // Count completed calendar months from startDate up to asOfDate
  let completedMonths = 0;
  while (
    completedMonths < 240 &&
    diffDaysIso(addMonthsIso(loan.startDate, completedMonths + 1), asOfDate) >= 0
  ) {
    completedMonths += 1;
  }

  const lastMonthAnchor = addMonthsIso(loan.startDate, completedMonths);
  const extraDays = Math.max(0, diffDaysIso(lastMonthAnchor, asOfDate));

  const rawMaturityDiff = diffDaysIso(maturityDate, asOfDate);
  const isOverdueBeyondMaturity = loan.status === 'active' && rawMaturityDiff > 0;
  const overdueDaysAfterMaturity = rawMaturityDiff > 0 ? rawMaturityDiff : 0;
  const daysLeftToMaturity = rawMaturityDiff < 0 ? Math.abs(rawMaturityDiff) : 0;

  // Build month-by-month statement schedule covering all planned months + any elapsed months past maturity + extra days
  const schedule: SawkarScheduleRow[] = [];
  let accruedInterestRaw = 0;
  const totalMonthRows = Math.max(loan.durationMonths, completedMonths);

  for (let m = 1; m <= totalMonthRows; m += 1) {
    const fromIso = addMonthsIso(loan.startDate, m - 1);
    const toIso = addMonthsIso(loan.startDate, m);
    const daysInRow = Math.max(1, diffDaysIso(fromIso, toIso));
    const isPastMaturity = m > loan.durationMonths;
    const isUpcoming = m > completedMonths;

    if (!isUpcoming) {
      const { interest, principalBase } = computeIntervalInterest(
        loan.principalAmount,
        loan.monthlyRatePercent,
        fromIso,
        toIso,
        true,
        principalEvents
      );
      accruedInterestRaw += interest;
      schedule.push({
        key: `m-${m}`,
        label: isPastMaturity
          ? `महिना ${toDevanagariDigits(m)} (मुदतीनंतर)`
          : `महिना ${toDevanagariDigits(m)}`,
        fromDate: fromIso,
        toDate: toIso,
        days: daysInRow,
        principalBase,
        interestAmount: Math.round(interest),
        isExtraDays: false,
        isPastMaturity,
        isUpcoming: false,
      });
    } else {
      // Planned future month (shown for statement transparency, not yet accrued)
      schedule.push({
        key: `m-${m}`,
        label: `महिना ${toDevanagariDigits(m)}`,
        fromDate: fromIso,
        toDate: toIso,
        days: daysInRow,
        principalBase: remainingPrincipal,
        interestAmount: Math.round(
          computeMonthlyInterest(remainingPrincipal, loan.monthlyRatePercent)
        ),
        isExtraDays: false,
        isPastMaturity: false,
        isUpcoming: true,
      });
    }
  }

  // Extra days row (e.g. +10 days past Month 3, or current partial month days)
  if (extraDays > 0) {
    const isPastMaturity = completedMonths >= loan.durationMonths;
    const { interest, principalBase } = computeIntervalInterest(
      loan.principalAmount,
      loan.monthlyRatePercent,
      lastMonthAnchor,
      asOfDate,
      false,
      principalEvents
    );
    accruedInterestRaw += interest;
    schedule.push({
      key: `extra-${extraDays}`,
      label: isPastMaturity
        ? `वरचे ${toDevanagariDigits(extraDays)} दिवस (मुदतीनंतर)`
        : `चालू महिन्याचे ${toDevanagariDigits(extraDays)} दिवस`,
      fromDate: lastMonthAnchor,
      toDate: asOfDate,
      days: extraDays,
      principalBase,
      interestAmount: Math.round(interest),
      isExtraDays: true,
      isPastMaturity,
      isUpcoming: false,
    });
  }

  const totalInterestAccrued = Math.round(accruedInterestRaw);
  const interestPaid = Math.round(loan.interestPaid);
  const principalPaid = Math.round(loan.principalPaid);
  const totalPaid = interestPaid + principalPaid;

  const interestDue =
    loan.status === 'completed' ? 0 : Math.max(0, totalInterestAccrued - interestPaid);
  const principalDue = loan.status === 'completed' ? 0 : remainingPrincipal;
  const totalPayableNow = interestDue + principalDue;

  const expectedMaturityInterest = initialMonthlyInterest * loan.durationMonths;
  const expectedMaturityTotal = loan.principalAmount + expectedMaturityInterest;

  return {
    principalAmount: loan.principalAmount,
    remainingPrincipal,
    monthlyRatePercent: loan.monthlyRatePercent,
    durationMonths: loan.durationMonths,
    startDate: loan.startDate,
    maturityDate,
    asOfDate,
    initialMonthlyInterest,
    currentMonthlyInterest,
    initialDailyInterest,
    currentDailyInterest,
    totalElapsedDays,
    completedMonths,
    extraDays,
    overdueDaysAfterMaturity,
    daysLeftToMaturity,
    isOverdueBeyondMaturity,
    totalInterestAccrued,
    interestPaid,
    principalPaid,
    totalPaid,
    interestDue,
    principalDue,
    totalPayableNow,
    expectedMaturityInterest,
    expectedMaturityTotal,
    schedule,
  };
}

export function buildSawkarWhatsAppStatementUrl(params: {
  financeName: string;
  ownerName: string;
  ownerMobile: string;
  loan: SawkarLoanRecord;
  summary: SawkarLoanSummary;
}): string {
  const { loan, summary } = params;
  const cleanPhone = loan.customerMobile.replace(/\D/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  const durationLine =
    summary.extraDays > 0
      ? `${toDevanagariDigits(summary.completedMonths)} महिने + ${toDevanagariDigits(summary.extraDays)} दिवस`
      : `${toDevanagariDigits(summary.completedMonths)} महिने`;

  const overdueLine = summary.isOverdueBeyondMaturity
    ? `\nमुदतीनंतर वरचे दिवस: ${toDevanagariDigits(summary.overdueDaysAfterMaturity)} दिवस`
    : '';

  const message =
    `*${params.financeName} — सावकार कर्ज स्टेटमेंट*\n` +
    `दिनांक: ${formatIsoDateMr(summary.asOfDate)}\n` +
    `ग्राहक: ${loan.customerName}\n\n` +
    `मुद्दल: ₹${formatNumberMr(loan.principalAmount)}\n` +
    `व्याजदर: ${toDevanagariDigits(loan.monthlyRatePercent)}% प्रति महिना\n` +
    `मासिक व्याज: ₹${formatNumberMr(summary.initialMonthlyInterest)}\n` +
    `प्रतिदिन वरचे व्याज: ₹${formatNumberMr(summary.initialDailyInterest)}\n` +
    `सुरुवात: ${formatIsoDateMr(loan.startDate)}\n` +
    `मुदत समाप्ती: ${formatIsoDateMr(summary.maturityDate)} (${toDevanagariDigits(loan.durationMonths)} महिने)\n` +
    `झालेला कालावधी: ${durationLine}${overdueLine}\n\n` +
    `एकूण व्याज (आजपर्यंत): ₹${formatNumberMr(summary.totalInterestAccrued)}\n` +
    `जमा व्याज: ₹${formatNumberMr(summary.interestPaid)}\n` +
    `बाकी व्याज: ₹${formatNumberMr(summary.interestDue)}\n` +
    `जमा मुद्दल: ₹${formatNumberMr(summary.principalPaid)}\n` +
    `बाकी मुद्दल: ₹${formatNumberMr(summary.principalDue)}\n` +
    `*एकूण देय रक्कम: ₹${formatNumberMr(summary.totalPayableNow)}*\n\n` +
    `धन्यवाद!\n` +
    `- ${params.ownerName} (${toDevanagariDigits(params.ownerMobile)})`;

  return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(message)}`;
}

export function getSawkarPaymentTypeLabelMr(type: SawkarPaymentRecord['paymentType']): string {
  switch (type) {
    case 'interest':
      return 'व्याज जमा';
    case 'principal':
      return 'मुद्दल जमा';
    case 'settlement':
      return 'पूर्ण बंद';
    default:
      return type;
  }
}
