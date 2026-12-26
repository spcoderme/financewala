import { useEffect, useState } from 'react';
import {
  X,
  Check,
  Phone,
  MessageCircle,
  PencilLine,
} from 'lucide-react';
import { LoanRecord, TenantRecord } from '../types';
import { getRemainingBalance, getTodayStatus } from '../data/sampleData';
import {
  buildWhatsAppReceiptUrl,
  buildWhatsAppReminderUrl,
  formatRupeeMr,
  toDevanagariDigits,
} from '../utils/marathi';

interface QuickCollectSheetProps {
  loan: LoanRecord | null;
  tenant: TenantRecord;
  hideAmounts: boolean;
  onClose: () => void;
  onSavePayment: (loan: LoanRecord, amount: number) => Promise<void>;
}

export function QuickCollectSheet({
  loan,
  tenant,
  hideAmounts,
  onClose,
  onSavePayment,
}: QuickCollectSheetProps) {
  const [amountText, setAmountText] = useState('');
  const [isEditingAmount, setIsEditingAmount] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loan) {
      const initial = loan.todayPaidAmount > 0 ? loan.todayPaidAmount : loan.installmentAmount;
      setAmountText(String(initial));
      setIsEditingAmount(false);
      setSaving(false);
    }
  }, [loan]);

  useEffect(() => {
    if (!loan) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [loan, onClose]);

  if (!loan) return null;

  const status = getTodayStatus(loan);
  const remaining = getRemainingBalance(loan);
  const daysLeft = Math.max(0, loan.totalDays - loan.completedDays);
  const parsedAmount = Math.max(0, Number(amountText.replace(/[^\d]/g, '')) || 0);

  const effectiveNewRemaining = Math.max(
    0,
    loan.fileAmount - (loan.paidAmount - loan.todayPaidAmount + parsedAmount)
  );

  // Tenant's finance name and owner mobile dynamically appear on every receipt / reminder
  const whatsAppUrl =
    status === 'paid'
      ? buildWhatsAppReceiptUrl({
          financeName: tenant.financeName,
          ownerName: tenant.ownerName,
          ownerMobile: tenant.mobile,
          customerMobile: loan.customerMobile,
          customerName: loan.customerName,
          paidToday: loan.todayPaidAmount,
          totalPaid: loan.paidAmount,
          remainingAmount: remaining,
        })
      : buildWhatsAppReminderUrl({
          financeName: tenant.financeName,
          ownerName: tenant.ownerName,
          ownerMobile: tenant.mobile,
          customerMobile: loan.customerMobile,
          customerName: loan.customerName,
          installmentAmount: loan.installmentAmount,
          remainingAmount: remaining,
          overdueDays: loan.overdueDays,
        });

  const handleSave = async () => {
    if (parsedAmount <= 0 || saving) return;
    setSaving(true);
    try {
      await onSavePayment(loan, parsedAmount);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-collect-title"
    >
      <button
        type="button"
        aria-label="बंद करा"
        onClick={onClose}
        className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] animate-backdrop-in cursor-pointer"
      />

      <div className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-sheet-up max-h-[92dvh] flex flex-col">
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#D1DBD8]" aria-hidden="true" />
        </div>

        <div className="px-5 pt-4 pb-3 border-b border-[#E8ECEB] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="quick-collect-title"
              className="text-xl font-bold text-[#0F1F1B] truncate"
            >
              {loan.customerName}
            </h2>
            <p className="text-[14px] text-[#52645F] mt-0.5 flex items-center flex-wrap gap-x-1.5">
              <span>{loan.customerArea}</span>
              <span aria-hidden="true">·</span>
              <span className="num-tabular">{toDevanagariDigits(loan.customerMobile)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करा"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#52645F] hover:bg-[#F1F4F3] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-5 overflow-y-auto space-y-5">
          <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#E8ECEB]">
            <div>
              <div className="text-[12px] text-[#52645F] font-medium">फाईल रक्कम</div>
              <div className="text-[16px] font-bold text-[#0F1F1B] mt-0.5 num-tabular">
                {formatRupeeMr(loan.fileAmount, hideAmounts)}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#52645F] font-medium">एकूण बाकी</div>
              <div className="text-[16px] font-bold text-[#B45309] mt-0.5 num-tabular">
                {formatRupeeMr(remaining, hideAmounts)}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#52645F] font-medium">बाकी दिवस</div>
              <div className="text-[16px] font-bold text-[#0F1F1B] mt-0.5 num-tabular">
                {toDevanagariDigits(daysLeft)} दिवस
              </div>
            </div>
          </div>

          <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-2xl p-5 text-center">
            <div className="text-[13px] font-medium text-[#52645F]">
              {status === 'paid' ? 'आज जमा केलेली रक्कम (दुरुस्त करा)' : 'आजचा हप्ता (आपोआप भरला आहे)'}
            </div>

            {isEditingAmount ? (
              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="text-3xl font-bold text-[#0B5D46]">₹</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value.replace(/[^\d]/g, ''))}
                  className="w-44 text-center text-3xl font-bold text-[#0F1F1B] bg-white border border-[#0B5D46] rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#0B5D46]/25 num-tabular"
                  aria-label="हप्त्याची रक्कम"
                />
              </div>
            ) : (
              <div className="mt-2 text-4xl font-extrabold text-[#0B5D46] num-tabular tracking-tight">
                {formatRupeeMr(parsedAmount, false)}
              </div>
            )}

            <div className="mt-3 flex items-center justify-center gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => setIsEditingAmount((prev) => !prev)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-[#0B5D46] font-semibold hover:bg-[#E8F3EF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <PencilLine className="w-4 h-4 shrink-0" />
                <span>{isEditingAmount ? 'तयार आहे' : 'रक्कम बदला'}</span>
              </button>
              <span className="text-[#CBD5D2]" aria-hidden="true">|</span>
              <span className="text-[#52645F] num-tabular">
                नंतर बाकी: {formatRupeeMr(effectiveNewRemaining, hideAmounts)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <a
              href={`tel:${loan.customerMobile}`}
              className="min-h-[48px] px-4 rounded-xl border border-[#D8E0DD] bg-white text-[#0F1F1B] font-semibold text-[14px] flex items-center justify-center gap-2 hover:bg-[#F3F6F5] transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4 text-[#0B5D46] shrink-0" />
              <span>कॉल करा</span>
            </a>
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] px-4 rounded-xl border border-[#D8E0DD] bg-white text-[#0F1F1B] font-semibold text-[14px] flex items-center justify-center gap-2 hover:bg-[#F3F6F5] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>{status === 'paid' ? 'पावती पाठवा' : 'व्हॉट्सॲप आठवण'}</span>
            </a>
          </div>

          <p className="text-[12px] text-center text-[#52645F]">
            पावतीवरील नाव: <strong>{tenant.financeName}</strong> · मो. {toDevanagariDigits(tenant.mobile)}
          </p>
        </div>

        <div className="px-5 pt-3 pb-safe border-t border-[#E8ECEB] bg-white shrink-0">
          <button
            type="button"
            disabled={parsedAmount <= 0 || saving}
            onClick={handleSave}
            className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[18px] flex items-center justify-center gap-2 hover:bg-[#084735] active:scale-[0.99] transition-all disabled:opacity-45 cursor-pointer"
          >
            <Check className="w-6 h-6 shrink-0" strokeWidth={2.5} />
            <span>
              {saving
                ? 'सेव्ह होत आहे...'
                : status === 'paid'
                ? 'दुरुस्ती सेव्ह करा'
                : 'सेव्ह करा (हप्ता जमा)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
