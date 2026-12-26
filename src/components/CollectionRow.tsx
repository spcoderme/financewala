import { ChevronRight, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { LoanRecord } from '../types';
import { getTodayStatus } from '../data/sampleData';
import { formatRupeeMr, getInitials, toDevanagariDigits } from '../utils/marathi';

interface CollectionRowProps {
  loan: LoanRecord;
  hideAmounts: boolean;
  onSelect: (loan: LoanRecord) => void;
}

export function CollectionRow({ loan, hideAmounts, onSelect }: CollectionRowProps) {
  const status = getTodayStatus(loan);
  const frequencyLabel = loan.frequency === 'daily' ? 'रोज' : 'आठवडा';

  const avatarStyles =
    status === 'paid'
      ? 'bg-[#E8F3EF] text-[#0B5D46]'
      : status === 'overdue'
      ? 'bg-[#FEE2E2] text-[#B91C1C]'
      : 'bg-[#EEF2F1] text-[#1F332E]';

  return (
    <button
      type="button"
      onClick={() => onSelect(loan)}
      className="w-full min-h-[76px] px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left transition-colors duration-150 hover:bg-[#F3F6F5] active:bg-[#EBF0EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B5D46] cursor-pointer"
    >
      <div
        className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${avatarStyles}`}
        aria-hidden="true"
      >
        {getInitials(loan.customerName)}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[17px] font-semibold text-[#0F1F1B] leading-snug truncate">
          {loan.customerName}
        </div>
        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[13px] text-[#52645F] mt-0.5">
          <span>{frequencyLabel} हप्ता</span>
          <span aria-hidden="true">·</span>
          <span className="num-tabular">
            दिवस {toDevanagariDigits(loan.completedDays)}/{toDevanagariDigits(loan.totalDays)}
          </span>
          {status === 'overdue' && loan.overdueDays > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#B91C1C] num-tabular">
                {toDevanagariDigits(loan.overdueDays)} दिवस थकित
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <div className="text-[18px] font-bold text-[#0F1F1B] leading-tight num-tabular">
            {formatRupeeMr(
              status === 'paid' ? loan.todayPaidAmount : loan.installmentAmount,
              hideAmounts
            )}
          </div>
          {status === 'paid' ? (
            <div className="inline-flex items-center justify-end gap-1 text-[12px] font-semibold text-[#047857] mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>जमा</span>
            </div>
          ) : status === 'overdue' ? (
            <div className="inline-flex items-center justify-end gap-1 text-[12px] font-semibold text-[#B91C1C] mt-0.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>थकित</span>
            </div>
          ) : (
            <div className="inline-flex items-center justify-end gap-1 text-[12px] font-semibold text-[#B45309] mt-0.5">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>बाकी</span>
            </div>
          )}
        </div>
        <ChevronRight className="w-5 h-5 text-[#8A9B96] shrink-0" aria-hidden="true" />
      </div>
    </button>
  );
}
