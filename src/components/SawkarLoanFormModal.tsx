import { useMemo, useState } from 'react';
import { X, UserCheck, UserPlus, Calendar, Calculator } from 'lucide-react';
import { CustomerRecord } from '../types';
import { formatRupeeMr, getTodayIsoDate, toDevanagariDigits } from '../utils/marathi';
import { isValidMobileNumber } from '../utils/pinHash';
import {
  addMonthsIso,
  computeDailyInterest,
  computeMonthlyInterest,
  formatIsoDateMr,
} from '../utils/sawkarCalc';

interface SawkarLoanFormModalProps {
  customers: CustomerRecord[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    existingCustomer: CustomerRecord | null;
    newCustomer: { name: string; mobile: string; area: string; address: string } | null;
    principalAmount: number;
    monthlyRatePercent: number;
    durationMonths: number;
    startDate: string;
    note: string;
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

const RATE_PRESETS = [2, 3, 4, 5];
const MONTH_PRESETS = [1, 3, 6, 12];
const AMOUNT_PRESETS = [50000, 100000, 200000];

export function SawkarLoanFormModal({
  customers,
  busy,
  onClose,
  onSubmit,
  onToast,
}: SawkarLoanFormModalProps) {
  const [mode, setMode] = useState<'existing' | 'new'>(customers.length > 0 ? 'existing' : 'new');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id ?? '');

  // New customer fields
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newAddress, setNewAddress] = useState('');

  // Sawkar loan terms
  const [principalText, setPrincipalText] = useState('100000');
  const [rateText, setRateText] = useState('3');
  const [monthsText, setMonthsText] = useState('3');
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [note, setNote] = useState('');

  const principal = Math.max(0, Number(principalText) || 0);
  const rate = Math.max(0, Number(rateText) || 0);
  const months = Math.max(1, Math.round(Number(monthsText) || 1));

  const monthlyInterest = useMemo(
    () => Math.round(computeMonthlyInterest(principal, rate)),
    [principal, rate]
  );
  const dailyInterest = useMemo(
    () => Math.round(computeDailyInterest(principal, rate)),
    [principal, rate]
  );
  const maturityDate = useMemo(() => addMonthsIso(startDate, months), [startDate, months]);
  const totalPeriodInterest = monthlyInterest * months;
  const totalAtMaturity = principal + totalPeriodInterest;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'existing') {
      if (!selectedCustomer) {
        onToast('कृपया यादीतून ग्राहक निवडा किंवा "नवीन ग्राहक" निवडा.');
        return;
      }
    } else {
      if (newName.trim().length < 2 || !isValidMobileNumber(newMobile)) {
        onToast('कृपया ग्राहकाचे योग्य नाव (किमान २ अक्षरे) व १० अंकी मोबाईल नंबर टाका.');
        return;
      }
    }

    if (principal < 500 || principal > 50000000) {
      onToast('कृपया योग्य मुद्दल रक्कम (किमान ₹५००) टाका.');
      return;
    }
    if (rate <= 0 || rate > 50) {
      onToast('कृपया योग्य मासिक व्याजदर (०.१% ते ५०%) टाका.');
      return;
    }
    if (months < 1 || months > 120) {
      onToast('कृपया योग्य मुदत (१ ते १२० महिने) टाका.');
      return;
    }

    await onSubmit({
      existingCustomer: mode === 'existing' ? selectedCustomer : null,
      newCustomer:
        mode === 'new'
          ? {
              name: newName.trim(),
              mobile: newMobile.trim(),
              area: newArea.trim() || 'मुख्य भाग',
              address: newAddress.trim(),
            }
          : null,
      principalAmount: principal,
      monthlyRatePercent: rate,
      durationMonths: months,
      startDate,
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
        className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto shadow-2xl animate-sheet-up"
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-[#E8ECEB]">
          <div>
            <h2 className="text-[20px] font-bold">नवीन सावकार कर्ज वाटप</h2>
            <p className="text-[13px] text-[#52645F]">
              दरमहा व्याज · मुदत संपल्यावर मुद्दल · वरच्या दिवसांचे व्याज आपोआप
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

        {/* Customer Mode Switch: Existing vs New */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#E9EFED] rounded-xl">
          <button
            type="button"
            onClick={() => setMode('existing')}
            className={`min-h-[44px] px-3 rounded-lg text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'existing' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>विद्यमान ग्राहक</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('new')}
            className={`min-h-[44px] px-3 rounded-lg text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'new' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>नवीन ग्राहक</span>
          </button>
        </div>

        {/* Customer Details */}
        {mode === 'existing' ? (
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-[#334842]">
              ग्राहक निवडा *
            </label>
            {customers.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[#FEF3C7]/60 border border-[#F59E0B]/30 text-[13px] text-[#92400E]">
                अजून एकही ग्राहक जोडलेला नाही. कृपया &quot;नवीन ग्राहक&quot; पर्याय वापरा.
              </div>
            ) : (
              <select
                required
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] font-medium"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {toDevanagariDigits(c.mobile)} ({c.area})
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="ग्राहकाचे पूर्ण नाव *"
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={newMobile}
                onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="मोबाईल नंबर *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
              />
              <input
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                placeholder="परिसर / भाग"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
            </div>
            <input
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="पूर्ण पत्ता (पर्यायी)"
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
            />
          </div>
        )}

        {/* Principal Amount + Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[13px] font-semibold text-[#334842]">मुद्दल रक्कम (₹) *</label>
            <div className="flex items-center gap-1.5">
              {AMOUNT_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPrincipalText(String(amt))}
                  className={`px-2 py-1 rounded-lg text-[12px] font-semibold num-tabular cursor-pointer border ${
                    principal === amt
                      ? 'bg-[#0B5D46] text-white border-[#0B5D46]'
                      : 'bg-[#F6F8F7] text-[#334842] border-[#D8E0DD]'
                  }`}
                >
                  {formatRupeeMr(amt)}
                </button>
              ))}
            </div>
          </div>
          <input
            required
            type="number"
            min={500}
            max={50000000}
            step={1}
            value={principalText}
            onChange={(e) => setPrincipalText(e.target.value)}
            placeholder="उदा. 100000"
            className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold num-tabular"
          />
        </div>

        {/* Monthly Rate (%) + Duration (Months) */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-[#334842]">
              व्याजदर (% महिना) *
            </label>
            <input
              required
              type="number"
              min={0.1}
              max={50}
              step={0.1}
              value={rateText}
              onChange={(e) => setRateText(e.target.value)}
              placeholder="उदा. 3"
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold num-tabular"
            />
            <div className="flex flex-wrap gap-1">
              {RATE_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRateText(String(r))}
                  className={`px-2 py-0.5 rounded-md text-[12px] font-semibold num-tabular cursor-pointer ${
                    rate === r ? 'bg-[#0B5D46] text-white' : 'bg-[#EEF2F0] text-[#334842]'
                  }`}
                >
                  {toDevanagariDigits(r)}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-[#334842]">
              मुदत (महिने) *
            </label>
            <input
              required
              type="number"
              min={1}
              max={120}
              step={1}
              value={monthsText}
              onChange={(e) => setMonthsText(e.target.value)}
              placeholder="उदा. 3"
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold num-tabular"
            />
            <div className="flex flex-wrap gap-1">
              {MONTH_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonthsText(String(m))}
                  className={`px-2 py-0.5 rounded-md text-[12px] font-semibold num-tabular cursor-pointer ${
                    months === m ? 'bg-[#0B5D46] text-white' : 'bg-[#EEF2F0] text-[#334842]'
                  }`}
                >
                  {toDevanagariDigits(m)} म.
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Start Date + Note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[13px] font-semibold text-[#334842] inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#0B5D46]" />
              <span>सुरुवात तारीख *</span>
            </label>
            <input
              required
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[13px] font-semibold text-[#334842]">
              टीप / तारण (पर्यायी)
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="उदा. चेक / जामीनदार नाव"
              className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
            />
          </div>
        </div>

        {/* Live Calculation Preview */}
        <div className="bg-[#E8F3EF] border border-[#C6E2D8] rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-[14px] font-bold text-[#0B5D46]">
            <Calculator className="w-4 h-4" />
            <span>आपोआप व्याज हिशेब</span>
          </div>
          <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-[13px]">
            <div>
              <div className="text-[#425550]">मासिक व्याज ({toDevanagariDigits(rate)}%)</div>
              <div className="text-[17px] font-extrabold text-[#0B5D46] num-tabular">
                {formatRupeeMr(monthlyInterest)} / महिना
              </div>
            </div>
            <div>
              <div className="text-[#425550]">वरच्या दिवसांचे व्याज</div>
              <div className="text-[17px] font-extrabold text-[#B45309] num-tabular">
                {formatRupeeMr(dailyInterest)} / दिवस
              </div>
            </div>
            <div>
              <div className="text-[#425550]">मुदत समाप्ती तारीख</div>
              <div className="font-bold text-[#0F1F1B]">{formatIsoDateMr(maturityDate)}</div>
            </div>
            <div>
              <div className="text-[#425550]">
                {toDevanagariDigits(months)} महिन्यांचे एकूण व्याज
              </div>
              <div className="font-bold text-[#0F1F1B] num-tabular">
                {formatRupeeMr(totalPeriodInterest)}
              </div>
            </div>
          </div>
          <div className="pt-2 border-t border-[#C6E2D8] flex items-center justify-between text-[13px]">
            <span className="text-[#334842]">मुदतीवर एकूण (मुद्दल + व्याज)</span>
            <strong className="text-[16px] text-[#0F1F1B] num-tabular">
              {formatRupeeMr(totalAtMaturity)}
            </strong>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || (mode === 'existing' && !selectedCustomer)}
          className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'सेव्ह होत आहे...' : 'सावकार कर्ज सेव्ह करा'}
        </button>
      </form>
    </div>
  );
}
