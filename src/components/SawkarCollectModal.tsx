import { useEffect, useMemo, useState } from 'react';
import { X, Check, Calendar, Banknote } from 'lucide-react';
import { SawkarLoanRecord, SawkarPaymentRecord, SawkarPaymentType } from '../types';
import { formatRupeeMr, getTodayIsoDate, toDevanagariDigits } from '../utils/marathi';
import { calculateSawkarLoanSummary } from '../utils/sawkarCalc';

interface SawkarCollectModalProps {
  loan: SawkarLoanRecord | null;
  payments: SawkarPaymentRecord[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    loan: SawkarLoanRecord;
    paymentType: SawkarPaymentType;
    interestComponent: number;
    principalComponent: number;
    paymentDate: string;
    note: string;
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

export function SawkarCollectModal({
  loan,
  payments,
  busy,
  onClose,
  onSubmit,
  onToast,
}: SawkarCollectModalProps) {
  const [paymentType, setPaymentType] = useState<SawkarPaymentType>('interest');
  const [paymentDate, setPaymentDate] = useState(getTodayIsoDate());
  const [interestText, setInterestText] = useState('0');
  const [principalText, setPrincipalText] = useState('0');
  const [note, setNote] = useState('');

  const summary = useMemo(() => {
    if (!loan) return null;
    return calculateSawkarLoanSummary(loan, payments, paymentDate);
  }, [loan, payments, paymentDate]);

  useEffect(() => {
    if (!loan || !summary) return;
    if (paymentType === 'interest') {
      const suggested = summary.interestDue > 0 ? summary.interestDue : summary.currentMonthlyInterest;
      setInterestText(String(suggested));
      setPrincipalText('0');
    } else if (paymentType === 'principal') {
      setInterestText('0');
      setPrincipalText(String(summary.principalDue));
    } else {
      setInterestText(String(summary.interestDue));
      setPrincipalText(String(summary.principalDue));
    }
  }, [loan?.id, paymentType, paymentDate]);

  if (!loan || !summary) return null;

  const intVal = Math.max(0, Math.round(Number(interestText) || 0));
  const prinVal = Math.max(0, Math.round(Number(principalText) || 0));
  const totalEntry = intVal + prinVal;
  const remainingPrinAfter = Math.max(0, summary.principalDue - prinVal);
  const remainingIntAfter = Math.max(0, summary.interestDue - intVal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalEntry <= 0) {
      onToast('कृपया ₹० पेक्षा जास्त रक्कम टाका.');
      return;
    }
    if (prinVal > summary.principalDue) {
      onToast(`मुद्दल रक्कम बाकी मुद्दलापेक्षा (${formatRupeeMr(summary.principalDue)}) जास्त नसावी.`);
      return;
    }
    await onSubmit({
      loan,
      paymentType,
      interestComponent: intVal,
      principalComponent: prinVal,
      paymentDate,
      note: note.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        aria-label="बंद करा"
        onClick={onClose}
        className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer animate-backdrop-in"
      />
      <form
        onSubmit={handleSubmit}
        className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto shadow-2xl animate-sheet-up"
      >
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#E8ECEB]">
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold truncate">{loan.customerName}</h2>
            <p className="text-[13px] text-[#52645F] num-tabular">
              मुद्दल: {formatRupeeMr(loan.principalAmount)} ·{' '}
              {toDevanagariDigits(loan.monthlyRatePercent)}% / महिना
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करा"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Due Strip */}
        <div className="grid grid-cols-2 gap-2.5 text-[13px]">
          <div className="bg-[#FEF3C7]/60 border border-[#F59E0B]/25 rounded-xl p-3">
            <div className="text-[#92400E] font-medium">बाकी व्याज (आजपर्यंत)</div>
            <div className="text-[18px] font-extrabold text-[#B45309] num-tabular mt-0.5">
              {formatRupeeMr(summary.interestDue)}
            </div>
            {summary.isOverdueBeyondMaturity && (
              <div className="text-[11px] font-semibold text-[#B91C1C] mt-0.5 num-tabular">
                +{toDevanagariDigits(summary.overdueDaysAfterMaturity)} वरचे दिवस समाविष्ट
              </div>
            )}
          </div>
          <div className="bg-[#E8F3EF] border border-[#C6E2D8] rounded-xl p-3">
            <div className="text-[#0B5D46] font-medium">बाकी मुद्दल</div>
            <div className="text-[18px] font-extrabold text-[#0B5D46] num-tabular mt-0.5">
              {formatRupeeMr(summary.principalDue)}
            </div>
            <div className="text-[11px] text-[#334842] mt-0.5 num-tabular">
              दररोज {formatRupeeMr(summary.currentDailyInterest)} व्याज
            </div>
          </div>
        </div>

        {/* Payment Type Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#E9EFED] rounded-xl">
          {(
            [
              { id: 'interest', label: 'व्याज जमा' },
              { id: 'principal', label: 'मुद्दल जमा' },
              { id: 'settlement', label: 'पूर्ण बंद' },
            ] as { id: SawkarPaymentType; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPaymentType(tab.id)}
              className={`min-h-[42px] px-2 rounded-lg text-[13px] font-bold cursor-pointer ${
                paymentType === tab.id ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Payment Date */}
        <div className="space-y-1">
          <label className="text-[13px] font-semibold text-[#334842] inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-[#0B5D46]" />
            <span>जमा तारीख</span>
          </label>
          <input
            required
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
          />
        </div>

        {/* Amount Fields */}
        <div className="grid grid-cols-2 gap-3">
          {(paymentType === 'interest' || paymentType === 'settlement') && (
            <div className={paymentType === 'interest' ? 'col-span-2' : ''}>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                व्याज रक्कम (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={interestText}
                onChange={(e) => setInterestText(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[18px] font-bold num-tabular"
              />
            </div>
          )}
          {(paymentType === 'principal' || paymentType === 'settlement') && (
            <div className={paymentType === 'principal' ? 'col-span-2' : ''}>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                मुद्दल रक्कम (₹)
              </label>
              <input
                type="number"
                min={0}
                max={summary.principalDue}
                step={1}
                value={principalText}
                onChange={(e) => setPrincipalText(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[18px] font-bold num-tabular"
              />
            </div>
          )}
        </div>

        {/* Note */}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="टीप (उदा. रोख / PhonePe / महिना १ व्याज)"
          className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[14px]"
        />

        {/* After Payment Preview */}
        <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-xl p-3.5 text-[13px] space-y-1">
          <div className="flex items-center justify-between font-bold text-[15px]">
            <span className="inline-flex items-center gap-1.5">
              <Banknote className="w-4 h-4 text-[#0B5D46]" />
              <span>एकूण जमा रक्कम</span>
            </span>
            <span className="text-[#0B5D46] num-tabular">{formatRupeeMr(totalEntry)}</span>
          </div>
          <div className="flex items-center justify-between text-[#52645F]">
            <span>जमानंतर बाकी व्याज</span>
            <span className="font-semibold num-tabular">{formatRupeeMr(remainingIntAfter)}</span>
          </div>
          <div className="flex items-center justify-between text-[#52645F]">
            <span>जमानंतर बाकी मुद्दल</span>
            <span className="font-semibold num-tabular">{formatRupeeMr(remainingPrinAfter)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || totalEntry <= 0}
          className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] inline-flex items-center justify-center gap-2 hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-5 h-5" />
          <span>
            {busy
              ? 'सेव्ह होत आहे...'
              : paymentType === 'settlement' || remainingPrinAfter === 0
              ? 'जमा करून कर्ज बंद करा'
              : `${formatRupeeMr(totalEntry)} जमा करा`}
          </span>
        </button>
      </form>
    </div>
  );
}
