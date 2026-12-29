import { useEffect, useState } from 'react';
import { X, SlidersHorizontal, Check } from 'lucide-react';
import { FrequencyType, HaptaConfig, TenantRecord } from '../types';
import { getTenantHaptaConfig } from '../services/firestoreService';
import { formatRupeeMr, toDevanagariDigits } from '../utils/marathi';

interface HaptaPlanModalProps {
  tenant: TenantRecord | null;
  onClose: () => void;
  onSave: (tenantId: string, config: HaptaConfig) => Promise<void>;
}

const PRESETS: { label: string; config: HaptaConfig }[] = [
  {
    label: '१०० दिवस · ८०%',
    config: {
      planTitle: '१०० दिवस · ८०% योजना',
      disbursedPercent: 80,
      totalDays: 100,
      weeklyMultiplier: 7,
      allowedFrequencies: ['daily', 'weekly'],
      minFileAmount: 5000,
      maxFileAmount: 500000,
    },
  },
  {
    label: '९० दिवस · ८५%',
    config: {
      planTitle: '९० दिवस · ८५% योजना',
      disbursedPercent: 85,
      totalDays: 90,
      weeklyMultiplier: 7,
      allowedFrequencies: ['daily', 'weekly'],
      minFileAmount: 10000,
      maxFileAmount: 300000,
    },
  },
  {
    label: '१२० दिवस · ७५%',
    config: {
      planTitle: '१२० दिवस · ७५% योजना',
      disbursedPercent: 75,
      totalDays: 120,
      weeklyMultiplier: 7,
      allowedFrequencies: ['daily', 'weekly'],
      minFileAmount: 10000,
      maxFileAmount: 1000000,
    },
  },
];

export function HaptaPlanModal({ tenant, onClose, onSave }: HaptaPlanModalProps) {
  const [planTitle, setPlanTitle] = useState('');
  const [disbursedPercent, setDisbursedPercent] = useState('80');
  const [totalDays, setTotalDays] = useState('100');
  const [weeklyMultiplier, setWeeklyMultiplier] = useState('7');
  const [allowDaily, setAllowDaily] = useState(true);
  const [allowWeekly, setAllowWeekly] = useState(true);
  const [minFileAmount, setMinFileAmount] = useState('5000');
  const [maxFileAmount, setMaxFileAmount] = useState('500000');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!tenant) return;
    const cfg = getTenantHaptaConfig(tenant);
    setPlanTitle(cfg.planTitle);
    setDisbursedPercent(String(cfg.disbursedPercent));
    setTotalDays(String(cfg.totalDays));
    setWeeklyMultiplier(String(cfg.weeklyMultiplier));
    setAllowDaily(cfg.allowedFrequencies.includes('daily'));
    setAllowWeekly(cfg.allowedFrequencies.includes('weekly'));
    setMinFileAmount(String(cfg.minFileAmount));
    setMaxFileAmount(String(cfg.maxFileAmount));
    setError('');
    setSaving(false);
  }, [tenant]);

  if (!tenant) return null;

  const pct = Math.max(10, Math.min(100, Number(disbursedPercent) || 80));
  const days = Math.max(7, Math.min(1000, Number(totalDays) || 100));
  const mult = Math.max(1, Math.min(30, Number(weeklyMultiplier) || 7));

  // Live Example Calculation for ₹1,00,000 file
  const exampleFile = 100000;
  const exampleDisbursed = Math.round((exampleFile * pct) / 100);
  const exampleProfit = exampleFile - exampleDisbursed;
  const exampleDaily = Math.round(exampleFile / days);
  const exampleWeekly = exampleDaily * mult;

  const applyPreset = (cfg: HaptaConfig) => {
    setPlanTitle(cfg.planTitle);
    setDisbursedPercent(String(cfg.disbursedPercent));
    setTotalDays(String(cfg.totalDays));
    setWeeklyMultiplier(String(cfg.weeklyMultiplier));
    setAllowDaily(cfg.allowedFrequencies.includes('daily'));
    setAllowWeekly(cfg.allowedFrequencies.includes('weekly'));
    setMinFileAmount(String(cfg.minFileAmount));
    setMaxFileAmount(String(cfg.maxFileAmount));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const allowedFrequencies: FrequencyType[] = [];
    if (allowDaily) allowedFrequencies.push('daily');
    if (allowWeekly) allowedFrequencies.push('weekly');
    if (allowedFrequencies.length === 0) {
      setError('कृपया किमान एक हप्ता प्रकार (रोज किंवा आठवडा) निवडा.');
      return;
    }

    const parsedMin = Math.max(500, Number(minFileAmount) || 5000);
    const parsedMax = Math.max(parsedMin, Number(maxFileAmount) || 500000);

    setSaving(true);
    try {
      await onSave(tenant.id, {
        planTitle: planTitle.trim() || `${toDevanagariDigits(days)} दिवस · ${toDevanagariDigits(pct)}% योजना`,
        disbursedPercent: pct,
        totalDays: days,
        weeklyMultiplier: mult,
        allowedFrequencies,
        minFileAmount: parsedMin,
        maxFileAmount: parsedMax,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'हप्ता प्लॅन सेव्ह करताना अडचण आली.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hapta-plan-title"
    >
      <button
        type="button"
        aria-label="बंद करा"
        onClick={onClose}
        className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
      />
      <form
        onSubmit={handleSubmit}
        className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E8ECEB]">
          <div>
            <h2
              id="hapta-plan-title"
              className="text-[20px] font-bold text-[#0F1F1B] flex items-center gap-2"
            >
              <SlidersHorizontal className="w-5 h-5 text-[#0B5D46] shrink-0" />
              <span>हप्ता प्लॅन सेट करा</span>
            </h2>
            <p className="text-[14px] text-[#52645F] mt-0.5">
              {tenant.financeName} · मालक: {tenant.ownerName}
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

        {/* Quick Presets */}
        <div className="space-y-2">
          <div className="text-[13px] font-semibold text-[#52645F]">तयार नमुने (एक क्लिकवर)</div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.config)}
                className="min-h-[38px] px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[13px] font-semibold text-[#0F1F1B] hover:border-[#0B5D46] hover:bg-[#E8F3EF] cursor-pointer whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Config Fields */}
        <div className="space-y-3.5">
          <div>
            <label className="block text-[13px] font-semibold text-[#334842] mb-1">
              हप्ता योजनेचे नाव
            </label>
            <input
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="उदा. १०० दिवस · ८०% योजना"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] focus:outline-none focus:border-[#0B5D46] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                हातात रक्कम (%)
              </label>
              <input
                type="number"
                min={10}
                max={100}
                required
                value={disbursedPercent}
                onChange={(e) => setDisbursedPercent(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold text-center num-tabular focus:outline-none focus:border-[#0B5D46] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                एकूण दिवस
              </label>
              <input
                type="number"
                min={7}
                max={1000}
                required
                value={totalDays}
                onChange={(e) => setTotalDays(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold text-center num-tabular focus:outline-none focus:border-[#0B5D46] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                आठवडा पट (×)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                required
                value={weeklyMultiplier}
                onChange={(e) => setWeeklyMultiplier(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] font-bold text-center num-tabular focus:outline-none focus:border-[#0B5D46] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                किमान फाईल रक्कम (₹)
              </label>
              <input
                type="number"
                min={500}
                step={500}
                required
                value={minFileAmount}
                onChange={(e) => setMinFileAmount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular focus:outline-none focus:border-[#0B5D46] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#334842] mb-1">
                कमाल फाईल रक्कम (₹)
              </label>
              <input
                type="number"
                min={500}
                step={1000}
                required
                value={maxFileAmount}
                onChange={(e) => setMaxFileAmount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular focus:outline-none focus:border-[#0B5D46] focus:bg-white"
              />
            </div>
          </div>

          {/* Allowed Frequencies Checkboxes */}
          <div className="space-y-1.5">
            <div className="text-[13px] font-semibold text-[#334842]">परवानगी असलेले हप्ता प्रकार</div>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-h-[46px] px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] flex items-center gap-2.5 cursor-pointer text-[14px] font-semibold">
                <input
                  type="checkbox"
                  checked={allowDaily}
                  onChange={(e) => setAllowDaily(e.target.checked)}
                  className="w-4 h-4 accent-[#0B5D46]"
                />
                <span>रोज हप्ता</span>
              </label>
              <label className="min-h-[46px] px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] flex items-center gap-2.5 cursor-pointer text-[14px] font-semibold">
                <input
                  type="checkbox"
                  checked={allowWeekly}
                  onChange={(e) => setAllowWeekly(e.target.checked)}
                  className="w-4 h-4 accent-[#0B5D46]"
                />
                <span>आठवडा हप्ता</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Calculation Preview */}
        <div className="bg-[#E8F3EF] rounded-2xl p-4 space-y-1.5 text-[14px] text-[#0F1F1B]">
          <div className="font-bold text-[#0B5D46]">
            उदाहरण (₹१,००,००० फाईलसाठी):
          </div>
          <div className="flex justify-between">
            <span className="text-[#334842]">ग्राहकाच्या हातात ({toDevanagariDigits(pct)}%):</span>
            <strong className="num-tabular">{formatRupeeMr(exampleDisbursed)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#334842]">नफा ({toDevanagariDigits(100 - pct)}%):</span>
            <strong className="text-[#047857] num-tabular">{formatRupeeMr(exampleProfit)}</strong>
          </div>
          {allowDaily && (
            <div className="flex justify-between">
              <span className="text-[#334842]">रोज हप्ता ({toDevanagariDigits(days)} दिवस):</span>
              <strong className="num-tabular">{formatRupeeMr(exampleDaily)}</strong>
            </div>
          )}
          {allowWeekly && (
            <div className="flex justify-between">
              <span className="text-[#334842]">आठवडा हप्ता (×{toDevanagariDigits(mult)}):</span>
              <strong className="num-tabular">{formatRupeeMr(exampleWeekly)}</strong>
            </div>
          )}
        </div>

        {error && (
          <p className="text-[13px] font-semibold text-[#B91C1C]">{error}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[17px] inline-flex items-center justify-center gap-2 hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-5 h-5" />
          <span>{saving ? 'सेव्ह होत आहे...' : 'हप्ता प्लॅन सेव्ह करा'}</span>
        </button>
      </form>
    </div>
  );
}
