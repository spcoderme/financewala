import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  FileText,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Clock,
  Landmark,
} from 'lucide-react';
import {
  CustomerRecord,
  SawkarLoanRecord,
  SawkarPaymentRecord,
  SawkarPaymentType,
  TenantRecord,
} from '../types';
import { formatRupeeMr, toDevanagariDigits } from '../utils/marathi';
import { calculateSawkarLoanSummary, formatIsoDateMr } from '../utils/sawkarCalc';
import { SawkarLoanFormModal } from './SawkarLoanFormModal';
import { SawkarCollectModal } from './SawkarCollectModal';
import { SawkarStatementModal } from './SawkarStatementModal';

interface SawkarSectionProps {
  tenant: TenantRecord;
  customers: CustomerRecord[];
  sawkarLoans: SawkarLoanRecord[];
  sawkarPayments: SawkarPaymentRecord[];
  hideAmounts: boolean;
  busy: boolean;
  onCreateSawkarLoan: (payload: {
    existingCustomer: CustomerRecord | null;
    newCustomer: { name: string; mobile: string; area: string; address: string } | null;
    principalAmount: number;
    monthlyRatePercent: number;
    durationMonths: number;
    startDate: string;
    note: string;
  }) => Promise<boolean>;
  onRecordSawkarPayment: (payload: {
    loan: SawkarLoanRecord;
    paymentType: SawkarPaymentType;
    interestComponent: number;
    principalComponent: number;
    paymentDate: string;
    note: string;
  }) => Promise<boolean>;
  onToast: (msg: string) => void;
}

type SawkarFilter = 'all' | 'active' | 'overdue' | 'completed';

export function SawkarSection({
  tenant,
  customers,
  sawkarLoans,
  sawkarPayments,
  hideAmounts,
  busy,
  onCreateSawkarLoan,
  onRecordSawkarPayment,
  onToast,
}: SawkarSectionProps) {
  const [filter, setFilter] = useState<SawkarFilter>('all');
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [collectLoan, setCollectLoan] = useState<SawkarLoanRecord | null>(null);
  const [statementLoan, setStatementLoan] = useState<SawkarLoanRecord | null>(null);

  const enrichedLoans = useMemo(() => {
    return sawkarLoans.map((loan) => ({
      loan,
      summary: calculateSawkarLoanSummary(
        loan,
        sawkarPayments.filter((p) => p.sawkarLoanId === loan.id)
      ),
    }));
  }, [sawkarLoans, sawkarPayments]);

  const totals = useMemo(() => {
    let principalOut = 0;
    let interestDue = 0;
    let interestCollected = 0;
    let overdueCount = 0;
    let activeCount = 0;
    let completedCount = 0;

    for (const { loan, summary } of enrichedLoans) {
      interestCollected += loan.interestPaid;
      if (loan.status === 'completed') {
        completedCount += 1;
      } else {
        activeCount += 1;
        principalOut += summary.principalDue;
        interestDue += summary.interestDue;
        if (summary.isOverdueBeyondMaturity) overdueCount += 1;
      }
    }

    return { principalOut, interestDue, interestCollected, overdueCount, activeCount, completedCount };
  }, [enrichedLoans]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedLoans.filter(({ loan, summary }) => {
      if (filter === 'active' && loan.status !== 'active') return false;
      if (filter === 'overdue' && !summary.isOverdueBeyondMaturity) return false;
      if (filter === 'completed' && loan.status !== 'completed') return false;
      if (q) {
        return (
          loan.customerName.toLowerCase().includes(q) ||
          loan.customerMobile.includes(q) ||
          loan.customerArea.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enrichedLoans, filter, search]);

  const tabs: { id: SawkarFilter; label: string; count: number }[] = [
    { id: 'all', label: 'सर्व', count: enrichedLoans.length },
    { id: 'active', label: 'चालू', count: totals.activeCount },
    { id: 'overdue', label: 'मुदत संपलेली', count: totals.overdueCount },
    { id: 'completed', label: 'पूर्ण', count: totals.completedCount },
  ];

  return (
    <section className="space-y-5">
      {/* Header + Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-bold">सावकार कर्ज (मासिक व्याज)</h2>
          <p className="text-[13px] text-[#52645F] mt-0.5">
            विद्यमान किंवा नवीन ग्राहकाला दरमहा व्याजाने मुदतीचे कर्ज वाटप, वरच्या दिवसांचा हिशेब आणि स्टेटमेंट.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="min-h-[48px] px-4 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#084735] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>सावकार कर्ज द्या</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#52645F]">
            <span>बाहेर असलेले मुद्दल</span>
            <Landmark className="w-4 h-4 text-[#0B5D46]" />
          </div>
          <div className="text-[22px] font-bold mt-2 num-tabular">
            {formatRupeeMr(totals.principalOut, hideAmounts)}
          </div>
          <div className="text-[12px] text-[#52645F] mt-0.5 num-tabular">
            {toDevanagariDigits(totals.activeCount)} चालू खाती
          </div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#52645F]">
            <span>आजपर्यंत बाकी व्याज</span>
            <Clock className="w-4 h-4 text-[#B45309]" />
          </div>
          <div className="text-[22px] font-bold text-[#B45309] mt-2 num-tabular">
            {formatRupeeMr(totals.interestDue, hideAmounts)}
          </div>
          <div className="text-[12px] text-[#52645F] mt-0.5">वरच्या दिवसांसह</div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#52645F]">
            <span>जमा झालेले व्याज</span>
            <TrendingUp className="w-4 h-4 text-[#047857]" />
          </div>
          <div className="text-[22px] font-bold text-[#047857] mt-2 num-tabular">
            {formatRupeeMr(totals.interestCollected, hideAmounts)}
          </div>
          <div className="text-[12px] text-[#52645F] mt-0.5">एकूण उत्पन्न</div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#52645F]">
            <span>मुदत संपलेली खाती</span>
            <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
          </div>
          <div className="text-[22px] font-bold text-[#B91C1C] mt-2 num-tabular">
            {toDevanagariDigits(totals.overdueCount)}
          </div>
          <div className="text-[12px] text-[#52645F] mt-0.5">अतिरिक्त दिवस व्याज चालू</div>
        </div>
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-[#52645F] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="नाव किंवा मोबाईलने शोधा"
            className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#D8E0DD] bg-white text-[14px]"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#E9EFED] rounded-xl overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] px-3 rounded-lg text-[13px] font-semibold cursor-pointer whitespace-nowrap num-tabular ${
                filter === tab.id ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              {tab.label} ({toDevanagariDigits(tab.count)})
            </button>
          ))}
        </div>
      </div>

      {/* Sawkar Loan List */}
      {filteredLoans.length === 0 ? (
        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-10 text-center space-y-2">
          <Landmark className="w-10 h-10 text-[#0B5D46] mx-auto opacity-80" />
          <div className="text-[16px] font-semibold">अजून सावकार कर्ज खाती नाहीत</div>
          <p className="text-[13px] text-[#52645F]">
            वरील &quot;सावकार कर्ज द्या&quot; बटणावर क्लिक करून विद्यमान किंवा नवीन ग्राहकाला कर्ज वाटप करा.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredLoans.map(({ loan, summary }) => (
            <article
              key={loan.id}
              className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[18px] font-bold text-[#0F1F1B] truncate">
                      {loan.customerName}
                    </h3>
                    <div className="text-[13px] text-[#52645F] num-tabular">
                      मो. {toDevanagariDigits(loan.customerMobile)} · {loan.customerArea}
                    </div>
                  </div>
                  {loan.status === 'completed' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] text-[12px] font-bold whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      पूर्ण
                    </span>
                  ) : summary.isOverdueBeyondMaturity ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEE2E2] text-[#991B1B] text-[12px] font-bold whitespace-nowrap num-tabular">
                      <AlertTriangle className="w-3.5 h-3.5" />+{toDevanagariDigits(summary.overdueDaysAfterMaturity)} दि.
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-[#E8F3EF] text-[#0B5D46] text-[12px] font-bold whitespace-nowrap num-tabular">
                      {toDevanagariDigits(summary.daysLeftToMaturity)} दि. बाकी
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 bg-[#F6F8F7] rounded-xl p-3 text-[12px]">
                  <div>
                    <div className="text-[#52645F]">मुद्दल</div>
                    <div className="text-[15px] font-bold num-tabular">
                      {formatRupeeMr(loan.principalAmount, hideAmounts)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52645F]">दर / महिना व्याज</div>
                    <div className="text-[14px] font-bold text-[#0B5D46] num-tabular">
                      {toDevanagariDigits(loan.monthlyRatePercent)}% ·{' '}
                      {formatRupeeMr(summary.currentMonthlyInterest, hideAmounts)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52645F]">मुदत समाप्ती</div>
                    <div className="font-bold text-[#0F1F1B] num-tabular">
                      {formatIsoDateMr(summary.maturityDate)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[13px] px-1">
                  <div className="text-[#52645F] num-tabular">
                    बाकी व्याज:{' '}
                    <strong className="text-[#B45309]">
                      {formatRupeeMr(summary.interestDue, hideAmounts)}
                    </strong>
                    {summary.extraDays > 0 && loan.status === 'active' && (
                      <span className="ml-1 text-[11px] text-[#B45309]">
                        (+{toDevanagariDigits(summary.extraDays)} दि.)
                      </span>
                    )}
                  </div>
                  <div className="text-[#0F1F1B] num-tabular">
                    एकूण देय:{' '}
                    <strong className="text-[15px] text-[#0B5D46]">
                      {formatRupeeMr(summary.totalPayableNow, hideAmounts)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2 border-t border-[#EEF2F0]">
                {loan.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setCollectLoan(loan)}
                    className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#084735] cursor-pointer"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>व्याज / मुद्दल घ्या</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStatementLoan(loan)}
                  className="flex-1 min-h-[46px] px-3 rounded-xl border border-[#D8E0DD] bg-white text-[#0F1F1B] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#F3F6F5] cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#0B5D46]" />
                  <span>स्टेटमेंट पहा</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <SawkarLoanFormModal
          customers={customers}
          busy={busy}
          onClose={() => setShowCreateModal(false)}
          onToast={onToast}
          onSubmit={async (payload) => {
            const ok = await onCreateSawkarLoan(payload);
            if (ok) setShowCreateModal(false);
          }}
        />
      )}

      {collectLoan && (
        <SawkarCollectModal
          loan={collectLoan}
          payments={sawkarPayments}
          busy={busy}
          onClose={() => setCollectLoan(null)}
          onToast={onToast}
          onSubmit={async (payload) => {
            const ok = await onRecordSawkarPayment(payload);
            if (ok) setCollectLoan(null);
          }}
        />
      )}

      {statementLoan && (
        <SawkarStatementModal
          loan={
            sawkarLoans.find((l) => l.id === statementLoan.id) ?? statementLoan
          }
          tenant={tenant}
          payments={sawkarPayments}
          onClose={() => setStatementLoan(null)}
          onOpenCollect={(loan) => {
            setStatementLoan(null);
            setCollectLoan(loan);
          }}
        />
      )}
    </section>
  );
}
