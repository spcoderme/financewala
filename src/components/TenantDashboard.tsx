import { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Users,
  Wallet,
  TrendingUp,
  Clock,
  CheckCircle2,
  UserPlus,
  Plus,
  LogOut,
  ShieldCheck,
  ReceiptIndianRupee,
  Trash2,
  X,
  Phone,
  Ban,
  Landmark,
} from 'lucide-react';
import {
  AppUserRecord,
  AuthProfileRecord,
  CollectionFilter,
  CustomerRecord,
  ExpenseRecord,
  FrequencyType,
  LoanRecord,
  SawkarLoanRecord,
  SawkarPaymentRecord,
  SawkarPaymentType,
  TenantRecord,
} from '../types';
import { calculateDashboardSummary, EXAMPLE_TENANT_SEED, getTodayStatus } from '../data/sampleData';
import {
  formatMarathiDate,
  formatRupeeMr,
  getMarathiMonthName,
  getPlanLabelMr,
  formatTimestampMr,
  toDevanagariDigits,
} from '../utils/marathi';
import { isValidMobileNumber } from '../utils/pinHash';
import {
  addTenantExpense,
  assignCustomerToCollector,
  createCollector,
  createCustomerWithLoan,
  createSawkarLoan,
  deleteTenantExpense,
  getTenantHaptaConfig,
  recordLoanPayment,
  recordSawkarPayment,
  seedTusharSampleLedger,
  toggleCollectorStatus,
} from '../services/firestoreService';
import { ProgressRing } from './ProgressRing';
import { CollectionRow } from './CollectionRow';
import { QuickCollectSheet } from './QuickCollectSheet';
import { BrandLogo } from './BrandLogo';
import { SawkarSection } from './SawkarSection';
import { PWAInstallButton } from './PWAInstallButton';

interface TenantDashboardProps {
  tenant: TenantRecord;
  profile: AuthProfileRecord;
  customers: CustomerRecord[];
  loans: LoanRecord[];
  teamUsers: AppUserRecord[];
  expenses: ExpenseRecord[];
  sawkarLoans: SawkarLoanRecord[];
  sawkarPayments: SawkarPaymentRecord[];
  loading: boolean;
  canReturnToSuperAdmin: boolean;
  onReturnToSuperAdmin: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

type OwnerTab = 'dashboard' | 'sawkar' | 'team' | 'expenses';

export function TenantDashboard({
  tenant,
  profile,
  customers,
  loans,
  teamUsers,
  expenses,
  sawkarLoans,
  sawkarPayments,
  loading,
  canReturnToSuperAdmin,
  onReturnToSuperAdmin,
  onRefresh,
  onSignOut,
  onToast,
}: TenantDashboardProps) {
  const isOwner = profile.role === 'owner';
  const [activeTab, setActiveTab] = useState<OwnerTab>('dashboard');
  const [filter, setFilter] = useState<CollectionFilter>('all');
  const [hideAmounts, setHideAmounts] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<LoanRecord | null>(null);

  // Modals
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showNewCollector, setShowNewCollector] = useState(false);
  const [showNewExpense, setShowNewExpense] = useState(false);
  const [showSeedModal, setShowSeedModal] = useState(false);
  const [busy, setBusy] = useState(false);

  // New Customer + Loan Form
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [custArea, setCustArea] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [fileAmount, setFileAmount] = useState('100000');
  const [frequency, setFrequency] = useState<FrequencyType>('daily');
  const [assignColId, setAssignColId] = useState('');

  // New Collector Form
  const [colName, setColName] = useState('');
  const [colMobile, setColMobile] = useState('');
  const [colEmail, setColEmail] = useState('');
  const [colPin, setColPin] = useState('');
  const [seedCollectorPin, setSeedCollectorPin] = useState('');

  // New Expense Form
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('प्रवास / पेट्रोल');

  const collectors = useMemo(
    () => teamUsers.filter((u) => u.role === 'collector'),
    [teamUsers]
  );

  const summary = useMemo(
    () => calculateDashboardSummary(loans, customers.length),
    [loans, customers.length]
  );

  const todayList = useMemo(() => {
    const list = loans.filter(
      (l) => l.todayDue && (l.status === 'active' || l.todayPaidAmount > 0)
    );
    const rank = { overdue: 0, pending: 1, paid: 2 };
    return [...list].sort((a, b) => rank[getTodayStatus(a)] - rank[getTodayStatus(b)]);
  }, [loans]);

  const filteredList = useMemo(() => {
    if (filter === 'all') return todayList;
    return todayList.filter((l) => getTodayStatus(l) === filter);
  }, [todayList, filter]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const haptaConfig = useMemo(() => getTenantHaptaConfig(tenant), [tenant]);
  const parsedFileAmount = Math.max(0, Number(fileAmount) || 0);
  const autoDisbursed = Math.round((parsedFileAmount * haptaConfig.disbursedPercent) / 100);
  const autoDaily = Math.round(parsedFileAmount / haptaConfig.totalDays);
  const autoWeekly = autoDaily * haptaConfig.weeklyMultiplier;

  const effectiveFrequency: FrequencyType = haptaConfig.allowedFrequencies.includes(frequency)
    ? frequency
    : haptaConfig.allowedFrequencies[0];

  const todayDateLabel = useMemo(() => formatMarathiDate(), []);
  const monthName = useMemo(() => getMarathiMonthName(), []);

  const formatActionError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      return 'सेव्ह करण्याची परवानगी नाकारली गेली. कृपया खात्याची स्थिती किंवा लॉगिन तपासून पुन्हा प्रयत्न करा.';
    }
    if (raw && !raw.trim().startsWith('{')) {
      return raw;
    }
    return fallback;
  };

  const handleSavePayment = async (loan: LoanRecord, amount: number) => {
    try {
      await recordLoanPayment({
        loan,
        amount,
        collectedByUserId: profile.appUserId,
        collectedByName: profile.name,
      });
      setSelectedLoan(null);
      await onRefresh();
      onToast(`${loan.customerName} यांचा हप्ता ${formatRupeeMr(amount)} जमा झाला.`);
    } catch (err) {
      onToast(formatActionError(err, 'हप्ता जमा करताना अडचण आली. कृपया पुन्हा प्रयत्न करा.'));
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (custName.trim().length < 2 || !isValidMobileNumber(custMobile) || parsedFileAmount <= 0) {
      onToast('कृपया योग्य नाव (किमान २ अक्षरे), १० अंकी मोबाईल व रक्कम टाका.');
      return;
    }
    if (parsedFileAmount < haptaConfig.minFileAmount || parsedFileAmount > haptaConfig.maxFileAmount) {
      onToast(
        `फाईल रक्कम ${formatRupeeMr(haptaConfig.minFileAmount)} ते ${formatRupeeMr(haptaConfig.maxFileAmount)} मध्ये असावी.`
      );
      return;
    }
    setBusy(true);
    try {
      await createCustomerWithLoan({
        tenantId: tenant.id,
        name: custName,
        mobile: custMobile,
        area: custArea.trim() || 'मुख्य भाग',
        address: custAddress,
        fileAmount: parsedFileAmount,
        frequency: effectiveFrequency,
        assignedCollectorId: assignColId,
        haptaConfig,
      });
      setCustName('');
      setCustMobile('');
      setCustArea('');
      setCustAddress('');
      setFileAmount('100000');
      setFrequency(haptaConfig.allowedFrequencies[0]);
      setAssignColId('');
      setShowNewCustomer(false);
      await onRefresh();
      onToast('नवीन ग्राहक व फाईल तयार झाली.');
    } catch (err) {
      onToast(formatActionError(err, 'ग्राहक सेव्ह होताना अडचण आली. कृपया पुन्हा प्रयत्न करा.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCollector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (colName.trim().length < 2 || !isValidMobileNumber(colMobile) || !/^\d{4,6}$/.test(colPin)) {
      onToast('कृपया नाव (किमान २ अक्षरे), १० अंकी मोबाईल व ४-६ अंकी PIN टाका.');
      return;
    }
    setBusy(true);
    try {
      await createCollector({
        tenantId: tenant.id,
        name: colName,
        mobile: colMobile,
        email: colEmail,
        pin: colPin,
      });
      setColName('');
      setColMobile('');
      setColEmail('');
      setColPin('');
      setShowNewCollector(false);
      await onRefresh();
      onToast('नवीन Collection Boy जोडला गेला.');
    } catch (err) {
      onToast(formatActionError(err, 'Collection Boy जोडताना अडचण आली.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignCustomer = async (customer: CustomerRecord, collectorId: string) => {
    try {
      const linkedLoan = loans.find((l) => l.customerId === customer.id);
      await assignCustomerToCollector({
        tenantId: tenant.id,
        customerId: customer.id,
        loanId: linkedLoan?.id,
        collectorId,
      });
      await onRefresh();
      onToast(`${customer.name} यांची नेमणूक अपडेट झाली.`);
    } catch (err) {
      onToast(formatActionError(err, 'नेमणूक अपडेट करताना अडचण आली.'));
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (expTitle.trim().length < 2 || amt <= 0) {
      onToast('कृपया खर्चाचे नाव (किमान २ अक्षरे) व रक्कम टाका.');
      return;
    }
    setBusy(true);
    try {
      await addTenantExpense({
        tenantId: tenant.id,
        title: expTitle,
        amount: amt,
        category: expCategory,
      });
      setExpTitle('');
      setExpAmount('');
      setShowNewExpense(false);
      await onRefresh();
      onToast('खर्च नोंदवला गेला.');
    } catch (err) {
      onToast(formatActionError(err, 'खर्च नोंदवताना अडचण आली.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSeedLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(seedCollectorPin)) {
      onToast('कृपया Collection Boy साठी ४-६ अंकी PIN टाका.');
      return;
    }
    setBusy(true);
    try {
      await seedTusharSampleLedger(seedCollectorPin);
      setSeedCollectorPin('');
      setShowSeedModal(false);
      await onRefresh();
      onToast('५ नमुना ग्राहक आणि १ Collection Boy जोडले गेले.');
    } catch (err) {
      onToast(formatActionError(err, 'नमुना ग्राहक भरताना अडचण आली.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSawkarLoan = async (payload: {
    existingCustomer: CustomerRecord | null;
    newCustomer: { name: string; mobile: string; area: string; address: string } | null;
    principalAmount: number;
    monthlyRatePercent: number;
    durationMonths: number;
    startDate: string;
    note: string;
  }): Promise<boolean> => {
    setBusy(true);
    try {
      await createSawkarLoan({
        tenantId: tenant.id,
        ...payload,
      });
      await onRefresh();
      onToast('सावकार कर्ज यशस्वीरित्या सेव्ह झाले.');
      return true;
    } catch (err) {
      onToast(formatActionError(err, 'सावकार कर्ज सेव्ह होताना अडचण आली.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleRecordSawkarPayment = async (payload: {
    loan: SawkarLoanRecord;
    paymentType: SawkarPaymentType;
    interestComponent: number;
    principalComponent: number;
    paymentDate: string;
    note: string;
  }): Promise<boolean> => {
    setBusy(true);
    try {
      await recordSawkarPayment({
        ...payload,
        collectedByUserId: profile.appUserId,
        collectedByName: profile.name,
      });
      await onRefresh();
      const total = payload.interestComponent + payload.principalComponent;
      onToast(
        payload.paymentType === 'settlement'
          ? `${payload.loan.customerName} यांचे सावकार कर्ज पूर्ण बंद झाले.`
          : `${payload.loan.customerName} यांची ${formatRupeeMr(total)} जमा नोंद झाली.`
      );
      return true;
    } catch (err) {
      onToast(formatActionError(err, 'व्याज / मुद्दल नोंद करताना अडचण आली.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const filterTabs: { id: CollectionFilter; label: string; count: number }[] = [
    { id: 'all', label: 'सर्व', count: todayList.length },
    {
      id: 'pending',
      label: 'बाकी',
      count: todayList.filter((a) => getTodayStatus(a) === 'pending').length,
    },
    {
      id: 'overdue',
      label: 'थकित',
      count: todayList.filter((a) => getTodayStatus(a) === 'overdue').length,
    },
    {
      id: 'paid',
      label: 'जमा',
      count: todayList.filter((a) => getTodayStatus(a) === 'paid').length,
    },
  ];

  return (
    <div className="min-h-dvh bg-[#F6F8F7] text-[#0F1F1B] flex flex-col">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E2E8E5]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <span className="text-[18px] sm:text-[20px] font-bold tracking-tight text-[#0F1F1B] truncate">
              {tenant.financeName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setHideAmounts((prev) => !prev)}
              className="min-h-[42px] px-2.5 rounded-xl flex items-center gap-1.5 text-[14px] font-semibold text-[#334842] hover:bg-[#F1F4F3] cursor-pointer whitespace-nowrap"
              aria-label={hideAmounts ? 'रक्कम दाखवा' : 'रक्कम लपवा'}
            >
              {hideAmounts ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{hideAmounts ? 'दाखवा' : 'लपवा'}</span>
            </button>

            {canReturnToSuperAdmin && (
              <button
                type="button"
                onClick={onReturnToSuperAdmin}
                className="min-h-[42px] px-2.5 rounded-xl bg-[#E8F3EF] text-[#0B5D46] text-[13px] font-bold inline-flex items-center gap-1 hover:bg-[#D8EBE4] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              aria-label="लॉग आउट"
              className="min-h-[42px] px-2.5 rounded-xl text-[#52645F] hover:bg-[#F1F4F3] inline-flex items-center cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-6">
        {/* Heading + Role Metadata */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] sm:text-[28px] font-bold leading-tight">
              {isOwner ? 'डॅशबोर्ड' : 'माझी वसुली यादी'}
            </h1>
            <p className="text-[14px] text-[#52645F] mt-0.5">
              {todayDateLabel} · {profile.name} ({isOwner ? 'Finance Owner' : 'Collection Boy'})
            </p>
          </div>

          {isOwner && (
            <div className="flex flex-wrap items-center gap-2">
              {tenant.id === EXAMPLE_TENANT_SEED.tenantId && customers.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowSeedModal(true)}
                  className="min-h-[46px] px-4 rounded-xl border border-[#0B5D46] bg-white text-[#0B5D46] text-[14px] font-semibold hover:bg-[#E8F3EF] cursor-pointer whitespace-nowrap"
                >
                  नमुना ग्राहक भरा
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewCustomer(true)}
                className="min-h-[46px] px-4 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:bg-[#084735] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>नवीन ग्राहक</span>
              </button>
            </div>
          )}
        </section>

        {/* Owner Segmented Navigation (Collection Boy sees dashboard/collection only!) */}
        {isOwner && (
          <div className="flex items-center gap-1 p-1 bg-[#E9EFED] rounded-xl w-fit max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold cursor-pointer whitespace-nowrap ${
                activeTab === 'dashboard' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              वसुली डॅशबोर्ड
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sawkar')}
              className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'sawkar' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>सावकार कर्ज ({toDevanagariDigits(sawkarLoans.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'team' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Collection Boy ({toDevanagariDigits(collectors.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'expenses' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
              }`}
            >
              <ReceiptIndianRupee className="w-4 h-4" />
              <span>खर्च</span>
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-5 bg-[#0B5D46] text-white rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-white/85">आजची वसुली</div>
                    <div className="text-[34px] sm:text-[40px] font-extrabold leading-tight mt-1 num-tabular">
                      {formatRupeeMr(summary.todayCollected, hideAmounts)}
                    </div>
                    <div className="text-[14px] text-white/80 mt-1.5 num-tabular">
                      एकूण लक्ष्य: {formatRupeeMr(summary.todayTarget, hideAmounts)}
                    </div>
                  </div>
                  <ProgressRing
                    percent={summary.collectionPercent}
                    size={94}
                    strokeWidth={9}
                    hidden={hideAmounts}
                  />
                </div>
                <div className="pt-4 border-t border-white/15 flex items-center justify-between gap-4 text-[14px]">
                  <span className="text-white/85 num-tabular">
                    {toDevanagariDigits(summary.todayPaidCount)} जमा ·{' '}
                    {toDevanagariDigits(summary.todayPendingCount)} बाकी
                  </span>
                  <span className="font-semibold text-[#FDE68A] num-tabular whitespace-nowrap">
                    {summary.todayOverdueCount > 0
                      ? `${toDevanagariDigits(summary.todayOverdueCount)} थकित`
                      : 'सर्व वेळेत'}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 gap-3.5 sm:gap-4">
                <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#52645F]">आज बाकी</span>
                    <Clock className="w-5 h-5 text-[#B45309] shrink-0" />
                  </div>
                  <div className="mt-3">
                    <div className="text-[24px] sm:text-[28px] font-bold num-tabular">
                      {formatRupeeMr(summary.todayPending, hideAmounts)}
                    </div>
                    <div className="text-[13px] text-[#B45309] font-medium mt-1 num-tabular">
                      {toDevanagariDigits(summary.todayPendingCount)} ग्राहक बाकी
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#52645F]">बाहेर असलेले पैसे</span>
                    <Wallet className="w-5 h-5 text-[#0B5D46] shrink-0" />
                  </div>
                  <div className="mt-3">
                    <div className="text-[24px] sm:text-[28px] font-bold num-tabular">
                      {formatRupeeMr(summary.totalOutstanding, hideAmounts)}
                    </div>
                    <div className="text-[13px] text-[#52645F] mt-1">
                      {isOwner ? 'फक्त तुमच्या खात्याची बाकी' : 'तुमच्याकडे नेमलेले ग्राहक'}
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#52645F]">एकूण ग्राहक</span>
                    <Users className="w-5 h-5 text-[#334842] shrink-0" />
                  </div>
                  <div className="mt-3">
                    <div className="text-[24px] sm:text-[28px] font-bold num-tabular">
                      {toDevanagariDigits(summary.totalCustomers)}
                    </div>
                    <div className="text-[13px] text-[#52645F] mt-1 num-tabular">
                      {toDevanagariDigits(summary.activeCustomers)} चालू ·{' '}
                      {toDevanagariDigits(summary.completedCustomers)} पूर्ण
                    </div>
                  </div>
                </div>

                {isOwner ? (
                  <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[#52645F]">एकूण नफा अंदाज</span>
                      <TrendingUp className="w-5 h-5 text-[#047857] shrink-0" />
                    </div>
                    <div className="mt-3">
                      <div className="text-[24px] sm:text-[28px] font-bold text-[#047857] num-tabular">
                        {formatRupeeMr(summary.monthProfit, hideAmounts)}
                      </div>
                      <div className="text-[13px] text-[#52645F] mt-1">
                        {monthName} · २०% फरक
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[#52645F]">भूमिका</span>
                      <ShieldCheck className="w-5 h-5 text-[#0B5D46] shrink-0" />
                    </div>
                    <div className="mt-3">
                      <div className="text-[18px] font-bold text-[#0B5D46]">
                        फक्त वसुली नोंद
                      </div>
                      <div className="text-[13px] text-[#52645F] mt-1">
                        मालकाने नेमून दिलेले ग्राहक
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Today's Collection List */}
            <section className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold">आजच्या वसुलीची यादी</h2>
                  <p className="text-[13px] text-[#52645F] mt-0.5">
                    हप्ता जमा करण्यासाठी ग्राहकाच्या नावावर टच करा.
                  </p>
                </div>
                <div className="grid grid-cols-4 sm:flex items-center gap-1 p-1 bg-[#E9EFED] rounded-xl">
                  {filterTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`min-h-[42px] px-2.5 sm:px-3.5 rounded-lg text-[14px] font-semibold cursor-pointer whitespace-nowrap num-tabular ${
                        filter === tab.id ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
                      }`}
                    >
                      {tab.label} ({toDevanagariDigits(tab.count)})
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8E5] rounded-2xl overflow-hidden divide-y divide-[#EEF2F0]">
                {loading ? (
                  <div className="py-12 px-5 text-center text-[#52645F]">लोड होत आहे...</div>
                ) : filteredList.length > 0 ? (
                  filteredList.map((loan) => (
                    <CollectionRow
                      key={loan.id}
                      loan={loan}
                      hideAmounts={hideAmounts}
                      onSelect={setSelectedLoan}
                    />
                  ))
                ) : (
                  <div className="py-12 px-5 text-center space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-[#0B5D46] mx-auto opacity-85" />
                    <p className="text-[16px] font-semibold">या यादीत सध्या ग्राहक नाहीत</p>
                    <p className="text-[14px] text-[#52645F]">
                      {isOwner && customers.length === 0
                        ? 'वरील "नवीन ग्राहक" किंवा "नमुना ग्राहक भरा" बटण वापरा.'
                        : 'इतर स्थिती पाहण्यासाठी वरील टॅब बदला.'}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* TAB: SAWKAR LOAN (Owner Only) */}
        {isOwner && activeTab === 'sawkar' && (
          <SawkarSection
            tenant={tenant}
            customers={customers}
            sawkarLoans={sawkarLoans}
            sawkarPayments={sawkarPayments}
            hideAmounts={hideAmounts}
            busy={busy}
            onCreateSawkarLoan={handleCreateSawkarLoan}
            onRecordSawkarPayment={handleRecordSawkarPayment}
            onToast={onToast}
          />
        )}

        {/* TAB 2: COLLECTION BOY MANAGEMENT (Owner Only) */}
        {isOwner && activeTab === 'team' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold">Collection Boy व्यवस्थापन</h2>
                <p className="text-[13px] text-[#52645F] mt-0.5">
                  कलेक्शन बॉयला फक्त नेमून दिलेले ग्राहकच दिसतील आणि तो फक्त वसुली नोंदवू शकतो.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCollector(true)}
                className="min-h-[46px] px-4 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:bg-[#084735] cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>नवीन Collection Boy</span>
              </button>
            </div>

            {collectors.length === 0 ? (
              <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 text-center text-[#52645F]">
                अजून एकही Collection Boy जोडलेला नाही.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {collectors.map((col) => {
                  const assignedCount = customers.filter(
                    (c) => c.assignedCollectorId === col.id
                  ).length;
                  return (
                    <div
                      key={col.id}
                      className="bg-white border border-[#E2E8E5] rounded-2xl p-5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[17px] font-bold">{col.name}</div>
                        <div className="text-[13px] text-[#52645F] mt-0.5 num-tabular">
                          मो. {toDevanagariDigits(col.mobile)} · नेमलेले ग्राहक: {toDevanagariDigits(assignedCount)}
                        </div>
                        <div
                          className={`text-[12px] font-semibold mt-1 ${
                            col.status === 'active' ? 'text-[#047857]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {col.status === 'active' ? 'चालू' : 'बंद'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await toggleCollectorStatus(
                              col.id,
                              col.status === 'active' ? 'blocked' : 'active'
                            );
                            await onRefresh();
                            onToast(`${col.name} यांची स्थिती अपडेट झाली.`);
                          } catch (err) {
                            onToast(formatActionError(err, 'स्थिती अपडेट करताना अडचण आली.'));
                          }
                        }}
                        className="min-h-[42px] px-3 rounded-xl border border-[#D8E0DD] text-[13px] font-semibold inline-flex items-center gap-1 hover:bg-[#F3F6F5] cursor-pointer whitespace-nowrap"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{col.status === 'active' ? 'बंद करा' : 'चालू करा'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Assign Specific Customers to Collector */}
            <div className="bg-white border border-[#E2E8E5] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E8ECEB] font-bold text-[16px]">
                ग्राहक वाटप (कोणता ग्राहक कोणाकडे द्यायचा)
              </div>
              {customers.length === 0 ? (
                <div className="p-6 text-center text-[#52645F] text-[14px]">
                  अजून ग्राहक नाहीत.
                </div>
              ) : (
                <div className="divide-y divide-[#EEF2F0]">
                  {customers.map((c) => (
                    <div
                      key={c.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div>
                        <div className="font-semibold text-[15px]">{c.name}</div>
                        <div className="text-[13px] text-[#52645F] num-tabular">
                          {c.area} · {toDevanagariDigits(c.mobile)}
                        </div>
                      </div>
                      <select
                        aria-label={`${c.name} साठी Collection Boy निवडा`}
                        value={c.assignedCollectorId}
                        onChange={(e) => handleAssignCustomer(c, e.target.value)}
                        className="min-h-[42px] px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[14px] font-medium cursor-pointer"
                      >
                        <option value="">फक्त मालकाकडे (Owner)</option>
                        {collectors.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: EXPENSES (Owner Only) */}
        {isOwner && activeTab === 'expenses' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold">खर्च नोंदवही</h2>
                <p className="text-[13px] text-[#52645F] mt-0.5 num-tabular">
                  एकूण खर्च: {formatRupeeMr(totalExpenses, hideAmounts)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewExpense(true)}
                className="min-h-[46px] px-4 rounded-xl bg-[#0B5D46] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:bg-[#084735] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>खर्च जोडा</span>
              </button>
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-2xl overflow-hidden divide-y divide-[#EEF2F0]">
              {expenses.length === 0 ? (
                <div className="p-8 text-center text-[#52645F]">अजून एकही खर्च नोंदवलेला नाही.</div>
              ) : (
                expenses.map((exp) => (
                  <div key={exp.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[16px]">{exp.title}</div>
                      <div className="text-[13px] text-[#52645F]">
                        {exp.category} · {exp.expenseDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[17px] font-bold text-[#B91C1C] num-tabular">
                        {formatRupeeMr(exp.amount, hideAmounts)}
                      </span>
                      <button
                        type="button"
                        aria-label="खर्च काढा"
                        onClick={async () => {
                          try {
                            await deleteTenantExpense(exp.id);
                            await onRefresh();
                            onToast('खर्च काढला.');
                          } catch (err) {
                            onToast(formatActionError(err, 'खर्च काढताना अडचण आली.'));
                          }
                        }}
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-[#B91C1C] hover:bg-[#FEE2E2]/60 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      {/* Quiet Tenant Footer */}
      <footer className="border-t border-[#E2E8E5] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-[#52645F]">
          <div className="flex items-center flex-wrap justify-center gap-x-2">
            <span className="font-semibold text-[#0F1F1B]">{tenant.financeName}</span>
            <span aria-hidden="true">·</span>
            <span>{tenant.ownerName}</span>
            <span aria-hidden="true">·</span>
            <a
              href={`tel:${tenant.mobile}`}
              className="inline-flex items-center gap-1 font-semibold text-[#0B5D46] num-tabular"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{toDevanagariDigits(tenant.mobile)}</span>
            </a>
          </div>
          <div>
            {getPlanLabelMr(tenant.plan)} · {formatTimestampMr(tenant.expiresAt)} पर्यंत
          </div>
        </div>
      </footer>

      {/* Quick Collect Sheet */}
      <QuickCollectSheet
        loan={selectedLoan}
        tenant={tenant}
        hideAmounts={hideAmounts}
        onClose={() => setSelectedLoan(null)}
        onSavePayment={handleSavePayment}
      />

      {/* New Customer + Loan Modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setShowNewCustomer(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleCreateCustomer}
            className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E8ECEB]">
              <h2 className="text-[20px] font-bold">नवीन ग्राहक व फाईल</h2>
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="ग्राहकाचे पूर्ण नाव *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={custMobile}
                  onChange={(e) => setCustMobile(e.target.value.replace(/\D/g, ''))}
                  placeholder="मोबाईल नंबर *"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
                />
                <input
                  required
                  value={custArea}
                  onChange={(e) => setCustArea(e.target.value)}
                  placeholder="परिसर / भाग *"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
                />
              </div>
              <input
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                placeholder="पूर्ण पत्ता (पर्यायी)"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="number"
                  min={haptaConfig.minFileAmount}
                  max={haptaConfig.maxFileAmount}
                  step={1}
                  value={fileAmount}
                  onChange={(e) => setFileAmount(e.target.value)}
                  placeholder="फाईल रक्कम *"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
                />
                <select
                  value={effectiveFrequency}
                  onChange={(e) => setFrequency(e.target.value as FrequencyType)}
                  className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
                >
                  {haptaConfig.allowedFrequencies.includes('daily') && (
                    <option value="daily">रोज हप्ता</option>
                  )}
                  {haptaConfig.allowedFrequencies.includes('weekly') && (
                    <option value="weekly">आठवडा हप्ता</option>
                  )}
                </select>
              </div>
              <div className="bg-[#E8F3EF] rounded-xl p-3.5 text-[13px] text-[#0F1F1B] space-y-1">
                <div className="font-semibold text-[#0B5D46]">{haptaConfig.planTitle}</div>
                <div>
                  हातात द्यायची रक्कम ({toDevanagariDigits(haptaConfig.disbursedPercent)}%):{' '}
                  <strong className="num-tabular">{formatRupeeMr(autoDisbursed)}</strong>
                </div>
                <div>
                  हप्ता:{' '}
                  <strong className="num-tabular">
                    {formatRupeeMr(effectiveFrequency === 'daily' ? autoDaily : autoWeekly)}
                  </strong>{' '}
                  ({effectiveFrequency === 'daily' ? 'रोज' : 'आठवडा'} ·{' '}
                  {toDevanagariDigits(haptaConfig.totalDays)} दिवस) · नफा:{' '}
                  <strong className="num-tabular">
                    {formatRupeeMr(parsedFileAmount - autoDisbursed)}
                  </strong>
                </div>
              </div>
              {collectors.length > 0 && (
                <select
                  value={assignColId}
                  onChange={(e) => setAssignColId(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
                >
                  <option value="">फक्त मालकाकडे (Owner)</option>
                  {collectors.map((c) => (
                    <option key={c.id} value={c.id}>Collection Boy: {c.name}</option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] cursor-pointer"
            >
              {busy ? 'सेव्ह होत आहे...' : 'ग्राहक व फाईल सेव्ह करा'}
            </button>
          </form>
        </div>
      )}

      {/* New Collector Modal */}
      {showNewCollector && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setShowNewCollector(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleCreateCollector}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">नवीन Collection Boy जोडा</h2>
              <button
                type="button"
                onClick={() => setShowNewCollector(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="पूर्ण नाव *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={colMobile}
                onChange={(e) => setColMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="मोबाईल नंबर *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
              />
              <input
                type="email"
                value={colEmail}
                onChange={(e) => setColEmail(e.target.value)}
                placeholder="Google ईमेल (पर्यायी)"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
              <input
                required
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={colPin}
                onChange={(e) => setColPin(e.target.value.replace(/\D/g, ''))}
                placeholder="लॉगिन PIN (४-६ अंकी) *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[16px] tracking-widest num-tabular"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] cursor-pointer"
            >
              {busy ? 'सेव्ह होत आहे...' : 'Collection Boy सेव्ह करा'}
            </button>
          </form>
        </div>
      )}

      {/* New Expense Modal */}
      {showNewExpense && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setShowNewExpense(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleAddExpense}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">नवीन खर्च नोंदवा</h2>
              <button
                type="button"
                onClick={() => setShowNewExpense(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="खर्चाचे कारण *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              />
              <input
                required
                type="number"
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="रक्कम (₹) *"
                className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] num-tabular"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px]"
              >
                <option value="प्रवास / पेट्रोल">प्रवास / पेट्रोल</option>
                <option value="पगार">पगार</option>
                <option value="ऑफिस खर्च">ऑफिस खर्च</option>
                <option value="इतर">इतर</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] cursor-pointer"
            >
              {busy ? 'सेव्ह होत आहे...' : 'खर्च सेव्ह करा'}
            </button>
          </form>
        </div>
      )}

      {/* Seed Sample Ledger Modal (runs inside सुरज पवार फायनान्स as Owner) */}
      {showSeedModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setShowSeedModal(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleSeedLedger}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">नमुना ग्राहक व वसुली यादी भरा</h2>
              <button
                type="button"
                onClick={() => setShowSeedModal(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[14px] text-[#52645F]">
              ५ नमुना ग्राहक (८०% रक्कम, रोज / आठवडा हप्ते) आणि १ Collection Boy (<strong>रवी कांबळे</strong>) जोडले जातील.
            </p>
            <input
              required
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={seedCollectorPin}
              onChange={(e) => setSeedCollectorPin(e.target.value.replace(/\D/g, ''))}
              placeholder="रवी कांबळे साठी ४-६ अंकी PIN"
              className="w-full h-14 text-center text-2xl tracking-[0.35em] font-bold border border-[#D8E0DD] bg-[#F6F8F7] rounded-xl num-tabular"
            />
            <button
              type="submit"
              disabled={busy || seedCollectorPin.length < 4}
              className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'भरत आहे...' : 'नमुना माहिती सेव्ह करा'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
