import { useMemo, useState } from 'react';
import {
  X,
  MessageCircle,
  Printer,
  Calendar,
  Wallet,
  Phone,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { SawkarLoanRecord, SawkarPaymentRecord, TenantRecord } from '../types';
import { formatRupeeMr, getTodayIsoDate, toDevanagariDigits } from '../utils/marathi';
import {
  buildSawkarWhatsAppStatementUrl,
  calculateSawkarLoanSummary,
  formatIsoDateMr,
  getSawkarPaymentTypeLabelMr,
} from '../utils/sawkarCalc';
import { BrandLogo } from './BrandLogo';

interface SawkarStatementModalProps {
  loan: SawkarLoanRecord | null;
  tenant: TenantRecord;
  payments: SawkarPaymentRecord[];
  onClose: () => void;
  onOpenCollect: (loan: SawkarLoanRecord) => void;
}

export function SawkarStatementModal({
  loan,
  tenant,
  payments,
  onClose,
  onOpenCollect,
}: SawkarStatementModalProps) {
  const [asOfDate, setAsOfDate] = useState(getTodayIsoDate());

  const loanPayments = useMemo(() => {
    if (!loan) return [];
    return payments
      .filter((p) => p.sawkarLoanId === loan.id)
      .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));
  }, [loan, payments]);

  const summary = useMemo(() => {
    if (!loan) return null;
    const targetDate = loan.status === 'completed' ? loan.closedDate || loan.lastPaymentDate || asOfDate : asOfDate;
    return calculateSawkarLoanSummary(loan, loanPayments, targetDate);
  }, [loan, loanPayments, asOfDate]);

  if (!loan || !summary) return null;

  const waUrl = buildSawkarWhatsAppStatementUrl({
    financeName: tenant.financeName,
    ownerName: tenant.ownerName,
    ownerMobile: tenant.mobile,
    loan,
    summary,
  });

  const elapsedLabel =
    summary.extraDays > 0
      ? `${toDevanagariDigits(summary.completedMonths)} महिने + ${toDevanagariDigits(summary.extraDays)} दिवस`
      : `${toDevanagariDigits(summary.completedMonths)} महिने`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        aria-label="बंद करा"
        onClick={onClose}
        className="fixed inset-0 bg-[#0F1F1B]/50 backdrop-blur-[2px] cursor-pointer no-print animate-backdrop-in"
      />
      <div className="sawkar-print-area relative w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[94dvh] overflow-y-auto shadow-2xl space-y-5 animate-sheet-up">
        {/* Statement Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8E5]">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <div className="text-[18px] sm:text-[20px] font-bold text-[#0F1F1B] truncate">
                {tenant.financeName}
              </div>
              <div className="text-[13px] text-[#52645F] num-tabular">
                सावकार कर्ज स्टेटमेंट · {tenant.ownerName} ({toDevanagariDigits(tenant.mobile)})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करा"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer shrink-0 no-print"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Customer Info + Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F6F8F7] border border-[#E2E8E5] rounded-2xl p-4">
          <div className="space-y-0.5">
            <div className="text-[18px] font-bold text-[#0F1F1B]">{loan.customerName}</div>
            <div className="text-[13px] text-[#52645F] flex flex-wrap items-center gap-x-2 num-tabular">
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" />
                {toDevanagariDigits(loan.customerMobile)}
              </span>
              <span>·</span>
              <span>{loan.customerArea}</span>
            </div>
            {loan.note && <div className="text-[12px] text-[#334842] pt-0.5">टीप: {loan.note}</div>}
          </div>

          <div className="flex items-center gap-2">
            {loan.status === 'completed' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D1FAE5] text-[#065F46] text-[13px] font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>पूर्ण (बंद)</span>
              </span>
            ) : summary.isOverdueBeyondMaturity ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-[13px] font-bold num-tabular">
                <AlertTriangle className="w-4 h-4" />
                <span>मुदत संपली (+{toDevanagariDigits(summary.overdueDaysAfterMaturity)} दिवस)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F3EF] text-[#0B5D46] text-[13px] font-bold num-tabular">
                <span>
                  चालू
                  <span className="no-print">
                    {' '}
                    ({toDevanagariDigits(summary.daysLeftToMaturity)} दिवस बाकी)
                  </span>
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Select Settlement Calculation Date (for Active loans) */}
        {loan.status === 'active' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-[#E2E8E5] rounded-xl px-3.5 py-2.5 no-print">
            <label className="text-[13px] font-semibold text-[#334842] inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#0B5D46]" />
              <span>दिनांकानुसार हिशेब पहा (वरचे दिवस मोजण्यासाठी)</span>
            </label>
            <input
              type="date"
              value={asOfDate}
              min={loan.startDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="h-10 px-3 rounded-lg border border-[#D8E0DD] bg-[#F6F8F7] text-[14px] font-semibold num-tabular"
            />
          </div>
        )}

        {/* Loan Terms & Balance Summary Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[13px]">
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-3">
            <div className="text-[#52645F]">मुद्दल रक्कम</div>
            <div className="text-[17px] font-bold num-tabular mt-0.5">
              {formatRupeeMr(loan.principalAmount)}
            </div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-3">
            <div className="text-[#52645F]">
              व्याजदर<span className="no-print"> / मुदत</span>
            </div>
            <div className="text-[16px] font-bold num-tabular mt-0.5">
              {toDevanagariDigits(loan.monthlyRatePercent)}% / महिना
              <span className="no-print"> · {toDevanagariDigits(loan.durationMonths)} म.</span>
            </div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-3">
            <div className="text-[#52645F]">मासिक / प्रतिदिन व्याज</div>
            <div className="text-[14px] font-bold num-tabular mt-0.5">
              {formatRupeeMr(summary.initialMonthlyInterest)} /{' '}
              <span className="text-[#B45309]">{formatRupeeMr(summary.initialDailyInterest)}</span>
            </div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-3">
            <div className="text-[#52645F]">झालेला कालावधी</div>
            <div className="text-[15px] font-bold num-tabular mt-0.5">{elapsedLabel}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
          <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-xl p-3.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-[#52645F]">सुरुवात तारीख:</span>
              <strong className="num-tabular">{formatIsoDateMr(loan.startDate)}</strong>
            </div>
            {summary.maturityDate <= summary.asOfDate ? (
              <div className="flex justify-between">
                <span className="text-[#52645F]">मुदत समाप्ती तारीख:</span>
                <strong className="num-tabular">{formatIsoDateMr(summary.maturityDate)}</strong>
              </div>
            ) : (
              <div className="flex justify-between no-print">
                <span className="text-[#52645F]">मुदत समाप्ती तारीख:</span>
                <strong className="num-tabular">{formatIsoDateMr(summary.maturityDate)}</strong>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#52645F]">हिशेब दिनांक:</span>
              <strong className="num-tabular">{formatIsoDateMr(summary.asOfDate)}</strong>
            </div>
          </div>

          <div className="bg-[#0B5D46] text-white rounded-xl p-3.5 space-y-1">
            <div className="flex justify-between text-white/85">
              <span>एकूण व्याज (आजपर्यंत):</span>
              <span className="font-semibold num-tabular">{formatRupeeMr(summary.totalInterestAccrued)}</span>
            </div>
            <div className="flex justify-between text-white/85">
              <span>जमा व्याज / जमा मुद्दल:</span>
              <span className="font-semibold num-tabular">
                {formatRupeeMr(summary.interestPaid)} / {formatRupeeMr(summary.principalPaid)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 mt-1 border-t border-white/20 text-[16px] font-extrabold">
              <span>एकूण देय बाकी:</span>
              <span className="num-tabular">{formatRupeeMr(summary.totalPayableNow)}</span>
            </div>
          </div>
        </div>

        {/* Month-wise Interest + Extra Days Breakdown Table */}
        <section className="space-y-2">
          <h3 className="text-[16px] font-bold text-[#0F1F1B]">महिनावार व्याज व वरचे दिवस तक्ता</h3>
          <div className="border border-[#E2E8E5] rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-[13px] min-w-[440px]">
              <thead className="bg-[#F6F8F7] text-[#334842] border-b border-[#E2E8E5]">
                <tr>
                  <th className="py-2.5 px-3 text-left font-bold">कालावधी</th>
                  <th className="py-2.5 px-3 text-left font-bold">तारीख ते तारीख</th>
                  <th className="py-2.5 px-3 text-right font-bold">मुद्दल आधार</th>
                  <th className="py-2.5 px-3 text-right font-bold">व्याज</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {summary.schedule
                  .filter((r) => !r.isUpcoming)
                  .length === 0 && (
                  <tr className="hidden print:table-row">
                    <td colSpan={4} className="py-3 px-3 text-center text-[#52645F]">
                      आजपर्यंत ({formatIsoDateMr(summary.asOfDate)}) कोणतेही व्याज देय नाही.
                    </td>
                  </tr>
                )}
                {summary.schedule.map((row) => (
                  <tr
                    key={row.key}
                    className={
                      row.isUpcoming
                        ? 'text-[#7A8C87] no-print'
                        : row.isPastMaturity
                        ? 'bg-[#FEF2F2]/70 text-[#991B1B]'
                        : row.isExtraDays
                        ? 'bg-[#FFFBEB]/80 text-[#92400E]'
                        : ''
                    }
                  >
                    <td className="py-2.5 px-3 font-semibold">
                      {row.label}
                      {row.isUpcoming && <span className="ml-1.5 text-[11px]">(पुढील)</span>}
                    </td>
                    <td className="py-2.5 px-3 text-[12px] num-tabular">
                      {formatIsoDateMr(row.fromDate)} – {formatIsoDateMr(row.toDate)}
                    </td>
                    <td className="py-2.5 px-3 text-right num-tabular">
                      {formatRupeeMr(row.principalBase)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold num-tabular">
                      {row.isUpcoming ? `(${formatRupeeMr(row.interestAmount)})` : formatRupeeMr(row.interestAmount)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#E8F3EF] font-bold text-[#0F1F1B]">
                  <td colSpan={3} className="py-2.5 px-3">
                    आजपर्यंत एकूण व्याज
                  </td>
                  <td className="py-2.5 px-3 text-right num-tabular">
                    {formatRupeeMr(summary.totalInterestAccrued)}
                  </td>
                </tr>
                <tr className="bg-white font-bold">
                  <td colSpan={3} className="py-2.5 px-3">
                    बाकी व्याज + बाकी मुद्दल ({formatRupeeMr(summary.interestDue)} +{' '}
                    {formatRupeeMr(summary.principalDue)})
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#0B5D46] text-[15px] num-tabular">
                    {formatRupeeMr(summary.totalPayableNow)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment History Table */}
        <section className="space-y-2">
          <h3 className="text-[16px] font-bold text-[#0F1F1B]">
            जमा झालेले व्यवहार ({toDevanagariDigits(loanPayments.length)})
          </h3>
          {loanPayments.length === 0 ? (
            <div className="p-5 rounded-2xl border border-[#E2E8E5] text-center text-[13px] text-[#52645F]">
              अजून एकही व्याज किंवा मुद्दल जमा नोंद झालेली नाही.
            </div>
          ) : (
            <div className="border border-[#E2E8E5] rounded-2xl overflow-hidden overflow-x-auto">
              <table className="w-full text-[13px] min-w-[440px]">
                <thead className="bg-[#F6F8F7] text-[#334842] border-b border-[#E2E8E5]">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">तारीख</th>
                    <th className="py-2.5 px-3 text-left font-bold">प्रकार</th>
                    <th className="py-2.5 px-3 text-right font-bold">व्याज</th>
                    <th className="py-2.5 px-3 text-right font-bold">मुद्दल</th>
                    <th className="py-2.5 px-3 text-right font-bold">एकूण</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {loanPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 num-tabular">
                        <div>{formatIsoDateMr(p.paymentDate)}</div>
                        {p.note && <div className="text-[11px] text-[#52645F]">{p.note}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        {getSawkarPaymentTypeLabelMr(p.paymentType)}
                      </td>
                      <td className="py-2.5 px-3 text-right num-tabular">
                        {p.interestComponent > 0 ? formatRupeeMr(p.interestComponent) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right num-tabular">
                        {p.principalComponent > 0 ? formatRupeeMr(p.principalComponent) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#047857] num-tabular">
                        {formatRupeeMr(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 no-print">
          {loan.status === 'active' && (
            <button
              type="button"
              onClick={() => onOpenCollect(loan)}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#084735] cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>व्याज / मुद्दल जमा करा</span>
            </button>
          )}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#25D366] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#1FB858]"
          >
            <MessageCircle className="w-4 h-4" />
            <span>व्हॉट्सॲप स्टेटमेंट</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[48px] px-4 rounded-xl border border-[#D8E0DD] bg-white text-[#0F1F1B] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#F3F6F5] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>प्रिंट / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
