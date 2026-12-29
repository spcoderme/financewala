import { useState } from 'react';
import {
  Building2,
  Plus,
  Ban,
  CheckCircle2,
  KeyRound,
  LogOut,
  BarChart3,
  ArrowRight,
  SlidersHorizontal,
  MessageCircle,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { HaptaPlanModal } from './HaptaPlanModal';
import { AppUserRecord, HaptaConfig, PlanType, TenantRecord } from '../types';
import {
  formatRupeeMr,
  formatTimestampMr,
  getDaysRemaining,
  getPlanLabelMr,
  isTenantExpired,
  toDevanagariDigits,
} from '../utils/marathi';
import {
  createTenantWithOwner,
  getTenantHaptaConfig,
  resetUserPin,
  seedExampleTusharTenant,
  updateTenantHaptaConfig,
  updateTenantPlan,
  updateTenantStatus,
  updateUserWhatsAppMobile,
} from '../services/firestoreService';
import { EXAMPLE_TENANT_SEED } from '../data/sampleData';
import { isValidMobileNumber } from '../utils/pinHash';

interface SuperAdminPanelProps {
  tenants: TenantRecord[];
  allUsers: AppUserRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenAsOwner: (tenant: TenantRecord, ownerUser: AppUserRecord) => Promise<void>;
  onOpenAsCollector: (tenant: TenantRecord, collectorUser: AppUserRecord) => Promise<void>;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

export function SuperAdminPanel({
  tenants,
  allUsers,
  loading,
  onRefresh,
  onOpenAsOwner,
  onOpenAsCollector,
  onSignOut,
  onToast,
}: SuperAdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'tenants' | 'reports'>('tenants');
  const [showCreate, setShowCreate] = useState(false);
  const [pinModalUser, setPinModalUser] = useState<{ user: AppUserRecord; financeName: string } | null>(null);
  const [waModalUser, setWaModalUser] = useState<{ user: AppUserRecord; financeName: string } | null>(null);
  const [haptaModalTenant, setHaptaModalTenant] = useState<TenantRecord | null>(null);
  const [seedPinModal, setSeedPinModal] = useState(false);

  // Create Tenant Form
  const [financeName, setFinanceName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [pin, setPin] = useState('');
  const [plan, setPlan] = useState<PlanType>('trial_14');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reset PIN & WhatsApp Mobile Forms
  const [newPin, setNewPin] = useState('');
  const [newWaMobile, setNewWaMobile] = useState('');
  const [waFormError, setWaFormError] = useState('');
  const [seedPin, setSeedPin] = useState('');

  const hasTusharSeed = tenants.some((t) => t.id === EXAMPLE_TENANT_SEED.tenantId);

  const totalCustomersAll = tenants.reduce((sum, t) => sum + (t.customerCount ?? 0), 0);
  const totalPaymentsAll = tenants.reduce((sum, t) => sum + (t.paymentCount ?? 0), 0);
  const activeTenantCount = tenants.filter(
    (t) => t.status === 'active' && !isTenantExpired(t.expiresAt)
  ).length;

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (financeName.trim().length < 2) {
      setFormError('कृपया फायनान्सचे नाव टाका.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('कृपया मालकाचे नाव टाका.');
      return;
    }
    if (!isValidMobileNumber(mobile)) {
      setFormError('मोबाईल नंबर १० अंकी असावा.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setFormError('PIN ४ ते ६ अंकी असावा.');
      return;
    }
    setSubmitting(true);
    try {
      await createTenantWithOwner({
        financeName,
        ownerName,
        mobile,
        ownerEmail,
        pin,
        plan,
      });
      setFinanceName('');
      setOwnerName('');
      setMobile('');
      setOwnerEmail('');
      setPin('');
      setPlan('trial_14');
      setShowCreate(false);
      await onRefresh();
      onToast('नवीन फायनान्स खाते तयार झाले.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'खाते तयार करताना अडचण आली.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedTushar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(seedPin.trim())) {
      onToast('कृपया ४ ते ६ अंकी PIN टाका.');
      return;
    }
    setSubmitting(true);
    try {
      await seedExampleTusharTenant(seedPin.trim());
      setSeedPin('');
      setSeedPinModal(false);
      await onRefresh();
      onToast('सुरज पवार फायनान्स हे उदाहरण खाते तयार झाले.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'उदाहरण खाते तयार करताना अडचण आली.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (tenant: TenantRecord) => {
    const nextStatus = tenant.status === 'active' ? 'blocked' : 'active';
    await updateTenantStatus(tenant.id, nextStatus);
    await onRefresh();
    onToast(
      nextStatus === 'blocked'
        ? `${tenant.financeName} बंद केले आहे (डेटा सुरक्षित आहे).`
        : `${tenant.financeName} पुन्हा चालू केले.`
    );
  };

  const handleChangePlan = async (tenant: TenantRecord, nextPlan: PlanType) => {
    await updateTenantPlan(tenant.id, nextPlan);
    await onRefresh();
    onToast(`${tenant.financeName} साठी ${getPlanLabelMr(nextPlan)} लागू केला.`);
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinModalUser) return;
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      onToast('नवीन PIN ४ ते ६ अंकी असावा.');
      return;
    }
    setSubmitting(true);
    try {
      await resetUserPin(pinModalUser.user.id, newPin.trim());
      setPinModalUser(null);
      setNewPin('');
      await onRefresh();
      onToast(`${pinModalUser.user.name} यांचा PIN सुरक्षितरीत्या रिसेट झाला.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PIN रिसेट करताना अडचण आली.');
    } finally {
      setSubmitting(false);
    }
  };

  const openWaModal = (user: AppUserRecord, fName: string) => {
    setWaModalUser({ user, financeName: fName });
    setNewWaMobile(user.mobile);
    setWaFormError('');
  };

  const handleUpdateWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waModalUser) return;
    setWaFormError('');
    if (!isValidMobileNumber(newWaMobile)) {
      setWaFormError('कृपया योग्य १० अंकी व्हॉट्सॲप नंबर टाका.');
      return;
    }
    setSubmitting(true);
    try {
      await updateUserWhatsAppMobile({
        userId: waModalUser.user.id,
        tenantId: waModalUser.user.tenant_id,
        role: waModalUser.user.role,
        mobile: newWaMobile,
      });
      const updatedName = waModalUser.user.name;
      setWaModalUser(null);
      setNewWaMobile('');
      await onRefresh();
      onToast(`${updatedName} यांचा व्हॉट्सॲप नंबर अपडेट झाला.`);
    } catch (err) {
      setWaFormError(err instanceof Error ? err.message : 'व्हॉट्सॲप नंबर अपडेट करताना अडचण आली.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F6F8F7] text-[#0F1F1B] flex flex-col">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E2E8E5]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <span className="text-[18px] sm:text-[20px] font-bold tracking-tight truncate">
              Super Admin पॅनेल
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[42px] px-3 rounded-xl inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#334842] hover:bg-[#F1F4F3] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>लॉग आउट</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-6">
        {/* Heading + Primary CTA */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] sm:text-[28px] font-bold leading-tight">
              सर्व फायनान्स खाती नियंत्रण
            </h1>
            <p className="text-[14px] text-[#52645F] mt-1">
              येथून खाती, प्लॅन व PIN नियंत्रित करा. सुरक्षा नियमानुसार ग्राहकांचा हिशेब बदलण्याची परवानगी येथे नाही.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!hasTusharSeed && (
              <button
                type="button"
                onClick={() => setSeedPinModal(true)}
                className="min-h-[48px] px-4 rounded-xl border border-[#0B5D46] text-[#0B5D46] bg-white font-semibold text-[14px] hover:bg-[#E8F3EF] cursor-pointer whitespace-nowrap"
              >
                उदाहरण खाते तयार करा (सुरज पवार)
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="min-h-[48px] px-5 rounded-xl bg-[#0B5D46] text-white font-bold text-[15px] inline-flex items-center gap-2 hover:bg-[#084735] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-5 h-5" />
              <span>नवीन फायनान्स खाते</span>
            </button>
          </div>
        </section>

        {/* Platform Summary KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5">
            <div className="text-[13px] font-semibold text-[#52645F]">एकूण फायनान्स</div>
            <div className="text-[28px] font-bold mt-1 num-tabular">
              {toDevanagariDigits(tenants.length)}
            </div>
            <div className="text-[13px] text-[#047857] font-medium mt-0.5 num-tabular">
              {toDevanagariDigits(activeTenantCount)} चालू
            </div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5">
            <div className="text-[13px] font-semibold text-[#52645F]">एकूण ग्राहक (सर्व)</div>
            <div className="text-[28px] font-bold mt-1 num-tabular">
              {toDevanagariDigits(totalCustomersAll)}
            </div>
            <div className="text-[13px] text-[#52645F] mt-0.5">फक्त संख्यात्मक माहिती</div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5">
            <div className="text-[13px] font-semibold text-[#52645F]">एकूण नोंदवलेले हप्ते</div>
            <div className="text-[28px] font-bold mt-1 num-tabular">
              {toDevanagariDigits(totalPaymentsAll)}
            </div>
            <div className="text-[13px] text-[#52645F] mt-0.5">वापर अहवाल</div>
          </div>
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-4 sm:p-5">
            <div className="text-[13px] font-semibold text-[#52645F]">डेटा सुरक्षा</div>
            <div className="text-[20px] font-bold text-[#0B5D46] mt-2">पूर्ण वेगळे</div>
            <div className="text-[13px] text-[#52645F] mt-0.5">tenant_id नियम लागू</div>
          </div>
        </section>

        {/* Segmented View Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#E9EFED] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('tenants')}
            className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'tenants' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>फायनान्स यादी</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`min-h-[42px] px-4 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'reports' ? 'bg-white text-[#0B5D46] shadow-xs' : 'text-[#425550]'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>वापर अहवाल</span>
          </button>
        </div>

        {/* Loading / Empty / List */}
        {loading ? (
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-10 text-center text-[#52645F]">
            माहिती लोड होत आहे...
          </div>
        ) : tenants.length === 0 ? (
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-10 text-center space-y-4">
            <Building2 className="w-10 h-10 text-[#0B5D46] mx-auto" />
            <div>
              <h2 className="text-[19px] font-bold">अजून एकही फायनान्स खाते नाही</h2>
              <p className="text-[14px] text-[#52645F] mt-1">
                सुरुवातीसाठी पहिले उदाहरण खाते (सुरज पवार फायनान्स) तयार करा.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSeedPinModal(true)}
              className="min-h-[48px] px-6 rounded-xl bg-[#0B5D46] text-white font-bold text-[15px] hover:bg-[#084735] cursor-pointer"
            >
              सुरज पवार फायनान्स तयार करा
            </button>
          </div>
        ) : activeTab === 'tenants' ? (
          <div className="space-y-4">
            {tenants.map((tenant) => {
              const expired = isTenantExpired(tenant.expiresAt);
              const daysLeft = getDaysRemaining(tenant.expiresAt);
              const ownerUser = allUsers.find(
                (u) => u.tenant_id === tenant.id && u.role === 'owner'
              );
              const collectorUsers = allUsers.filter(
                (u) => u.tenant_id === tenant.id && u.role === 'collector'
              );

              return (
                <div
                  key={tenant.id}
                  className="bg-white border border-[#E2E8E5] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-[20px] font-bold text-[#0F1F1B]">
                        {tenant.financeName}
                      </h2>
                      <div className="text-[14px] text-[#52645F] mt-0.5 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                        <span>मालक: {tenant.ownerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="num-tabular">{toDevanagariDigits(tenant.mobile)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="num-tabular">
                          ग्राहक: {toDevanagariDigits(tenant.customerCount ?? 0)}
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div
                        className={`text-[14px] font-bold ${
                          tenant.status === 'blocked' || expired
                            ? 'text-[#B91C1C]'
                            : 'text-[#047857]'
                        }`}
                      >
                        {tenant.status === 'blocked'
                          ? 'बंद (Blocked)'
                          : expired
                          ? 'मुदत संपली'
                          : `चालू (${toDevanagariDigits(Math.max(0, daysLeft))} दिवस बाकी)`}
                      </div>
                      <div className="text-[13px] text-[#52645F] mt-0.5">
                        {getPlanLabelMr(tenant.plan)} · {formatTimestampMr(tenant.expiresAt)} पर्यंत
                      </div>
                    </div>
                  </div>

                  {/* Active Hapta Plan Rule Line */}
                  {(() => {
                    const hCfg = getTenantHaptaConfig(tenant);
                    const freqText =
                      hCfg.allowedFrequencies.length === 2
                        ? 'रोज व आठवडा'
                        : hCfg.allowedFrequencies[0] === 'daily'
                        ? 'फक्त रोज'
                        : 'फक्त आठवडा';
                    return (
                      <div className="bg-[#F6F8F7] rounded-xl px-3.5 py-2.5 text-[13px] text-[#334842] flex items-center flex-wrap gap-x-2 gap-y-1">
                        <span className="font-semibold text-[#0B5D46]">हप्ता नियम:</span>
                        <span className="num-tabular">
                          हातात {toDevanagariDigits(hCfg.disbursedPercent)}%
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="num-tabular">
                          {toDevanagariDigits(hCfg.totalDays)} दिवस
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{freqText}</span>
                        <span aria-hidden="true">·</span>
                        <span className="num-tabular">
                          फाईल: {formatRupeeMr(hCfg.minFileAmount)}–{formatRupeeMr(hCfg.maxFileAmount)}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Action Controls */}
                  <div className="pt-3 border-t border-[#EEF2F0] flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label={`${tenant.financeName} प्लॅन बदला`}
                      value={tenant.plan}
                      onChange={(e) => handleChangePlan(tenant, e.target.value as PlanType)}
                      className="min-h-[44px] px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[14px] font-semibold text-[#0F1F1B] cursor-pointer"
                    >
                      <option value="trial_14">मोफत चाचणी (१४ दिवस)</option>
                      <option value="monthly">मासिक प्लॅन (३० दिवस)</option>
                      <option value="yearly">वार्षिक प्लॅन (३६५ दिवस)</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(tenant)}
                      className={`min-h-[44px] px-3.5 rounded-xl border text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        tenant.status === 'active'
                          ? 'border-[#FECACA] text-[#B91C1C] bg-white hover:bg-[#FEE2E2]/50'
                          : 'border-[#A7F3D0] text-[#047857] bg-white hover:bg-[#D1FAE5]/40'
                      }`}
                    >
                      {tenant.status === 'active' ? (
                        <>
                          <Ban className="w-4 h-4" />
                          <span>खाते बंद करा</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>खाते चालू करा</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setHaptaModalTenant(tenant)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[#0B5D46]/35 bg-[#F4FAF8] text-[#0B5D46] text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#E8F3EF] cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>हप्ता प्लॅन</span>
                    </button>

                    {ownerUser && (
                      <button
                        type="button"
                        onClick={() => openWaModal(ownerUser, tenant.financeName)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[#25D366]/40 bg-[#F0FDF4] text-[#15803D] text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#DCFCE7] cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>व्हॉट्सॲप नंबर</span>
                      </button>
                    )}

                    {ownerUser && (
                      <button
                        type="button"
                        onClick={() => setPinModalUser({ user: ownerUser, financeName: tenant.financeName })}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[#D8E0DD] bg-white text-[#0F1F1B] text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3F6F5] cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-4 h-4 text-[#0B5D46]" />
                        <span>PIN रिसेट</span>
                      </button>
                    )}

                    {ownerUser && (
                      <button
                        type="button"
                        onClick={() => onOpenAsOwner(tenant, ownerUser)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#E8F3EF] text-[#0B5D46] text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#D8EBE4] cursor-pointer whitespace-nowrap sm:ml-auto"
                      >
                        <span>Owner म्हणून उघडा</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}

                    {collectorUsers.length > 0 && (
                      <div className="w-full pt-2.5 mt-1 border-t border-[#F0F3F2] flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-semibold text-[#52645F]">
                          Collection Boy:
                        </span>
                        {collectorUsers.map((col) => (
                          <div
                            key={col.id}
                            className="inline-flex items-center gap-1.5 bg-[#F6F8F7] border border-[#E2E8E5] rounded-xl pl-2.5 pr-1 py-1 text-[13px]"
                          >
                            <span className="font-semibold text-[#0F1F1B]">{col.name}</span>
                            <span className="text-[#52645F] num-tabular">
                              {toDevanagariDigits(col.mobile)}
                            </span>
                            <button
                              type="button"
                              aria-label={`${col.name} व्हॉट्सॲप नंबर बदला`}
                              onClick={() => openWaModal(col, tenant.financeName)}
                              className="h-8 px-2 rounded-lg bg-[#DCFCE7] text-[#15803D] font-semibold inline-flex items-center gap-1 hover:bg-[#BBF7D0] cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>बदला</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenAsCollector(tenant, col)}
                              className="h-8 px-2 rounded-lg bg-white border border-[#D8E0DD] text-[#334842] font-semibold hover:bg-[#EEF2F0] cursor-pointer"
                            >
                              दृश्य
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Usage Report Table */
          <div className="bg-white border border-[#E2E8E5] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-[13px] font-semibold text-[#52645F]">
                  <th className="py-3.5 px-5">फायनान्स</th>
                  <th className="py-3.5 px-4">प्लॅन</th>
                  <th className="py-3.5 px-4 text-right">ग्राहक</th>
                  <th className="py-3.5 px-4 text-right">फाईल संख्या</th>
                  <th className="py-3.5 px-4 text-right">नोंदवलेले हप्ते</th>
                  <th className="py-3.5 px-5 text-right">एकूण वसुली</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0] text-[15px]">
                {tenants.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F9FBFA]">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[#0F1F1B]">{t.financeName}</div>
                      <div className="text-[13px] text-[#52645F]">{t.ownerName}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[14px] text-[#334842]">
                      {getPlanLabelMr(t.plan)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold num-tabular">
                      {toDevanagariDigits(t.customerCount ?? 0)}
                    </td>
                    <td className="py-3.5 px-4 text-right num-tabular">
                      {toDevanagariDigits(t.loanCount ?? 0)}
                    </td>
                    <td className="py-3.5 px-4 text-right num-tabular">
                      {toDevanagariDigits(t.paymentCount ?? 0)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-bold text-[#0B5D46] num-tabular">
                      {formatRupeeMr(t.totalCollected ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Create New Tenant Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setShowCreate(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleCreateTenant}
            className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E8ECEB]">
              <h2 className="text-[20px] font-bold">नवीन फायनान्स खाते बनवा</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
                aria-label="बंद करा"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                  फायनान्सचे नाव *
                </label>
                <input
                  required
                  value={financeName}
                  onChange={(e) => setFinanceName(e.target.value)}
                  placeholder="उदा. श्री स्वामी फायनान्स"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] focus:outline-none focus:border-[#0B5D46] focus:bg-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                    मालकाचे नाव *
                  </label>
                  <input
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="उदा. सुरेश पवार"
                    className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] focus:outline-none focus:border-[#0B5D46] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                    मोबाईल नंबर *
                  </label>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="10 अंकी नंबर"
                    className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] focus:outline-none focus:border-[#0B5D46] focus:bg-white num-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                  मालकाचा Google ईमेल (लॉगिन आमंत्रणासाठी, पर्यायी)
                </label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@gmail.com"
                  className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] focus:outline-none focus:border-[#0B5D46] focus:bg-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                    लॉगिन PIN (४-६ अंकी) *
                  </label>
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-full h-12 px-3.5 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[18px] tracking-widest focus:outline-none focus:border-[#0B5D46] focus:bg-white num-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#334842] mb-1">
                    प्लॅन निवडा *
                  </label>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as PlanType)}
                    className="w-full h-12 px-3 rounded-xl border border-[#D8E0DD] bg-[#F6F8F7] text-[15px] font-medium focus:outline-none focus:border-[#0B5D46]"
                  >
                    <option value="trial_14">मोफत चाचणी (१४ दिवस)</option>
                    <option value="monthly">मासिक (३० दिवस)</option>
                    <option value="yearly">वार्षिक (३६५ दिवस)</option>
                  </select>
                </div>
              </div>
              {formError && (
                <p className="text-[13px] font-semibold text-[#B91C1C]">{formError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-14 rounded-2xl bg-[#0B5D46] text-white font-bold text-[17px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'तयार होत आहे...' : 'फायनान्स खाते सेव्ह करा'}
            </button>
          </form>
        </div>
      )}

      {/* Reset PIN Modal */}
      {pinModalUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setPinModalUser(null)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleResetPin}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">PIN रिसेट करा</h2>
              <button
                type="button"
                onClick={() => setPinModalUser(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
                aria-label="बंद करा"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[14px] text-[#52645F]">
              {pinModalUser.financeName} · <strong>{pinModalUser.user.name}</strong>
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="नवीन ४-६ अंकी PIN"
              className="w-full h-14 text-center text-2xl tracking-[0.4em] font-bold border border-[#D8E0DD] bg-[#F6F8F7] rounded-xl focus:outline-none focus:border-[#0B5D46] num-tabular"
            />
            <button
              type="submit"
              disabled={submitting || newPin.length < 4}
              className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'सेव्ह होत आहे...' : 'नवीन PIN सेव्ह करा'}
            </button>
          </form>
        </div>
      )}

      {/* Update WhatsApp Number Modal */}
      {waModalUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setWaModalUser(null)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleUpdateWhatsApp}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">व्हॉट्सॲप नंबर बदला</h2>
              <button
                type="button"
                onClick={() => setWaModalUser(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
                aria-label="बंद करा"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F6F8F7] rounded-xl p-3.5 text-[14px] space-y-0.5">
              <div className="font-bold text-[#0F1F1B]">{waModalUser.user.name}</div>
              <div className="text-[13px] text-[#52645F]">
                {waModalUser.financeName} ·{' '}
                {waModalUser.user.role === 'owner' ? 'Finance Owner' : 'Collection Boy'}
              </div>
              <div className="text-[13px] text-[#52645F] num-tabular">
                सध्याचा नंबर: {toDevanagariDigits(waModalUser.user.mobile)}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-[#334842]">
                नवीन १० अंकी व्हॉट्सॲप नंबर *
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                autoFocus
                required
                value={newWaMobile}
                onChange={(e) => setNewWaMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="98XXXXXXXX"
                className="w-full h-14 px-4 text-center text-2xl tracking-[0.12em] font-bold border border-[#D8E0DD] bg-[#F6F8F7] rounded-xl focus:outline-none focus:border-[#0B5D46] focus:bg-white num-tabular"
              />
              {waModalUser.user.role === 'owner' && (
                <p className="text-[12px] text-[#52645F]">
                  हा नंबर सर्व व्हॉट्सॲप पावत्या, आठवण संदेश व सावकार स्टेटमेंटवर आपोआप दिसेल.
                </p>
              )}
              {waFormError && (
                <p className="text-[13px] font-semibold text-[#B91C1C]">{waFormError}</p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={submitting || newWaMobile.length !== 10}
                className="flex-1 h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'सेव्ह होत आहे...' : 'नंबर सेव्ह करा'}
              </button>
              {newWaMobile.length === 10 && (
                <a
                  href={`https://wa.me/91${newWaMobile}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-13 px-4 rounded-2xl bg-[#25D366] text-white font-bold text-[14px] inline-flex items-center justify-center gap-1.5 hover:bg-[#1FB858] whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>तपासा</span>
                </a>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Seed First Example Account Modal (सुरज पवार फायनान्स) */}
      {seedPinModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <button
            type="button"
            aria-label="बंद करा"
            onClick={() => setSeedPinModal(false)}
            className="fixed inset-0 bg-[#0F1F1B]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <form
            onSubmit={handleSeedTushar}
            className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">पहिले उदाहरण खाते तयार करा</h2>
              <button
                type="button"
                onClick={() => setSeedPinModal(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F1F4F3] cursor-pointer"
                aria-label="बंद करा"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F6F8F7] rounded-xl p-4 text-[14px] space-y-1">
              <div><strong>फायनान्स:</strong> {EXAMPLE_TENANT_SEED.financeName}</div>
              <div><strong>मालक:</strong> {EXAMPLE_TENANT_SEED.ownerName}</div>
              <div><strong>मोबाईल:</strong> {toDevanagariDigits(EXAMPLE_TENANT_SEED.ownerMobile)}</div>
              <div><strong>भूमिका:</strong> Finance Owner</div>
            </div>
            <div>
              <label className="block text-[14px] font-semibold text-[#334842] mb-1.5">
                सुरज पवार यांच्यासाठी ४-६ अंकी PIN सेट करा
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={seedPin}
                onChange={(e) => setSeedPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full h-14 text-center text-2xl tracking-[0.4em] font-bold border border-[#D8E0DD] bg-[#F6F8F7] rounded-xl focus:outline-none focus:border-[#0B5D46] num-tabular"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || seedPin.length < 4}
              className="w-full h-13 rounded-2xl bg-[#0B5D46] text-white font-bold text-[16px] hover:bg-[#084735] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'तयार होत आहे...' : 'खाते तयार करा'}
            </button>
          </form>
        </div>
      )}

      {/* Per-Tenant Hapta Plan Config Modal */}
      <HaptaPlanModal
        tenant={haptaModalTenant}
        onClose={() => setHaptaModalTenant(null)}
        onSave={async (tenantId: string, config: HaptaConfig) => {
          await updateTenantHaptaConfig(tenantId, config);
          setHaptaModalTenant(null);
          await onRefresh();
          onToast(`हप्ता प्लॅन अपडेट झाला (${config.planTitle}).`);
        }}
      />
    </div>
  );
}
