import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  PLATFORM_TENANT_ID,
} from '../firebase';
import {
  AccountStatus,
  AppUserRecord,
  AuthProfileRecord,
  CustomerRecord,
  ExpenseRecord,
  FrequencyType,
  HaptaConfig,
  InviteRecord,
  LoanRecord,
  PaymentRecord,
  PlanType,
  SawkarLoanRecord,
  SawkarPaymentRecord,
  SawkarPaymentType,
  TenantRecord,
  UserRole,
} from '../types';
import { getPlanDurationDays, getTodayIsoDate } from '../utils/marathi';
import { hashPin, makeSafeId } from '../utils/pinHash';
import { addMonthsIso, computeDailyInterest, computeMonthlyInterest } from '../utils/sawkarCalc';
import { EXAMPLE_TENANT_SEED } from '../data/sampleData';

export const DEFAULT_HAPTA_CONFIG: HaptaConfig = {
  planTitle: '१०० दिवस · ८०% योजना',
  disbursedPercent: 80,
  totalDays: 100,
  weeklyMultiplier: 7,
  allowedFrequencies: ['daily', 'weekly'],
  minFileAmount: 5000,
  maxFileAmount: 500000,
};

export function getTenantHaptaConfig(tenant?: TenantRecord | null): HaptaConfig {
  const cfg = tenant?.haptaConfig;
  if (!cfg) return DEFAULT_HAPTA_CONFIG;
  return {
    planTitle: cfg.planTitle ?? DEFAULT_HAPTA_CONFIG.planTitle,
    disbursedPercent: cfg.disbursedPercent || DEFAULT_HAPTA_CONFIG.disbursedPercent,
    totalDays: cfg.totalDays || DEFAULT_HAPTA_CONFIG.totalDays,
    weeklyMultiplier: cfg.weeklyMultiplier || DEFAULT_HAPTA_CONFIG.weeklyMultiplier,
    allowedFrequencies:
      Array.isArray(cfg.allowedFrequencies) && cfg.allowedFrequencies.length > 0
        ? cfg.allowedFrequencies
        : DEFAULT_HAPTA_CONFIG.allowedFrequencies,
    minFileAmount: cfg.minFileAmount || DEFAULT_HAPTA_CONFIG.minFileAmount,
    maxFileAmount: cfg.maxFileAmount || DEFAULT_HAPTA_CONFIG.maxFileAmount,
  };
}

function computeExpiryTimestamp(plan: PlanType, fromDate: Date = new Date()): Timestamp {
  const expiry = new Date(fromDate.getTime());
  expiry.setDate(expiry.getDate() + getPlanDurationDays(plan));
  return Timestamp.fromDate(expiry);
}

// ---------- Auth Profile & Invite Operations ----------

export async function getAuthProfile(uid: string): Promise<AuthProfileRecord | null> {
  const path = `authProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'authProfiles', uid));
    return snap.exists() ? (snap.data() as AuthProfileRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getInviteByEmail(email: string): Promise<InviteRecord | null> {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  const path = `invites/${key}`;
  try {
    const snap = await getDoc(doc(db, 'invites', key));
    return snap.exists() ? (snap.data() as InviteRecord) : null;
  } catch {
    return null;
  }
}

export async function setMyAuthProfile(params: {
  uid: string;
  tenant_id: string;
  appUserId: string;
  role: UserRole;
  name: string;
  mobile: string;
  email: string;
  isNew: boolean;
}): Promise<void> {
  const path = `authProfiles/${params.uid}`;
  try {
    const payload = {
      uid: params.uid,
      tenant_id: params.tenant_id,
      appUserId: params.appUserId,
      role: params.role,
      name: params.name.trim(),
      mobile: params.mobile.trim(),
      email: params.email.trim().toLowerCase(),
      updatedAt: serverTimestamp(),
    };
    if (params.isNew) {
      await setDoc(doc(db, 'authProfiles', params.uid), payload);
    } else {
      await updateDoc(doc(db, 'authProfiles', params.uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, params.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function claimInviteProfile(invite: InviteRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('कृपया आधी Google ने लॉगिन करा.');
  const path = `authProfiles/${user.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'authProfiles', user.uid), {
      uid: user.uid,
      tenant_id: invite.tenant_id,
      appUserId: invite.appUserId,
      role: invite.role,
      name: invite.name,
      mobile: invite.mobile,
      email: user.email.toLowerCase(),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'invites', invite.email.toLowerCase()));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Super Admin Tenant Operations ----------

export async function listAllTenants(): Promise<TenantRecord[]> {
  const path = 'tenants';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TenantRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllUsersAdmin(): Promise<AppUserRecord[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getTenantById(tenantId: string): Promise<TenantRecord | null> {
  const path = `tenants/${tenantId}`;
  try {
    const snap = await getDoc(doc(db, 'tenants', tenantId));
    return snap.exists() ? (snap.data() as TenantRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createTenantWithOwner(params: {
  tenantId?: string;
  ownerUserId?: string;
  financeName: string;
  ownerName: string;
  mobile: string;
  ownerEmail?: string;
  pin: string;
  plan: PlanType;
}): Promise<{ tenantId: string; ownerUserId: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');

  const tenantId = params.tenantId ?? makeSafeId('tenant');
  const ownerUserId = params.ownerUserId ?? makeSafeId('user');
  const pinHash = await hashPin(params.pin);
  const cleanEmail = (params.ownerEmail ?? '').trim().toLowerCase();

  try {
    const batch = writeBatch(db);
    const tenantRef = doc(db, 'tenants', tenantId);
    batch.set(tenantRef, {
      id: tenantId,
      financeName: params.financeName.trim(),
      ownerName: params.ownerName.trim(),
      mobile: params.mobile.trim(),
      ...(cleanEmail ? { ownerEmail: cleanEmail } : {}),
      plan: params.plan,
      expiresAt: computeExpiryTimestamp(params.plan),
      status: 'active' as AccountStatus,
      haptaConfig: DEFAULT_HAPTA_CONFIG,
      customerCount: 0,
      loanCount: 0,
      paymentCount: 0,
      totalDisbursed: 0,
      totalCollected: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const userRef = doc(db, 'users', ownerUserId);
    batch.set(userRef, {
      id: ownerUserId,
      tenant_id: tenantId,
      name: params.ownerName.trim(),
      mobile: params.mobile.trim(),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      pinHash,
      role: 'owner' as UserRole,
      status: 'active' as AccountStatus,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (cleanEmail) {
      batch.set(doc(db, 'invites', cleanEmail), {
        email: cleanEmail,
        tenant_id: tenantId,
        appUserId: ownerUserId,
        role: 'owner',
        name: params.ownerName.trim(),
        mobile: params.mobile.trim(),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { tenantId, ownerUserId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}`);
  }
}

export async function updateTenantStatus(tenantId: string, status: AccountStatus): Promise<void> {
  const path = `tenants/${tenantId}`;
  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTenantPlan(tenantId: string, plan: PlanType): Promise<void> {
  const path = `tenants/${tenantId}`;
  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      plan,
      expiresAt: computeExpiryTimestamp(plan),
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTenantHaptaConfig(
  tenantId: string,
  config: HaptaConfig
): Promise<void> {
  const path = `tenants/${tenantId}`;
  const cleanFrequencies: FrequencyType[] = Array.from(new Set(config.allowedFrequencies)).filter(
    (f): f is FrequencyType => f === 'daily' || f === 'weekly'
  );
  if (cleanFrequencies.length === 0) {
    throw new Error('किमान एक हप्ता प्रकार निवडा (रोज किंवा आठवडा).');
  }
  const safeConfig: HaptaConfig = {
    planTitle: config.planTitle.trim().slice(0, 80),
    disbursedPercent: Math.max(10, Math.min(100, Math.round(config.disbursedPercent))),
    totalDays: Math.max(7, Math.min(1000, Math.round(config.totalDays))),
    weeklyMultiplier: Math.max(1, Math.min(30, Math.round(config.weeklyMultiplier))),
    allowedFrequencies: cleanFrequencies,
    minFileAmount: Math.max(500, Math.min(50000000, Math.round(config.minFileAmount))),
    maxFileAmount: Math.max(
      Math.max(500, Math.round(config.minFileAmount)),
      Math.min(50000000, Math.round(config.maxFileAmount))
    ),
  };

  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      haptaConfig: safeConfig,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetUserPin(userId: string, newPin: string): Promise<void> {
  const path = `users/${userId}`;
  const pinHash = await hashPin(newPin);
  try {
    await updateDoc(doc(db, 'users', userId), {
      pinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserWhatsAppMobile(params: {
  userId: string;
  tenantId: string;
  role: UserRole;
  mobile: string;
}): Promise<void> {
  const cleanMobile = params.mobile.replace(/\D/g, '').trim();
  if (!/^[0-9]{10}$/.test(cleanMobile)) {
    throw new Error('कृपया योग्य १० अंकी व्हॉट्सॲप मोबाईल नंबर टाका.');
  }

  const path = `users/${params.userId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.userId), {
      mobile: cleanMobile,
      updatedAt: serverTimestamp(),
    });
    // Keep tenant WhatsApp/contact mobile in sync when editing the Finance Owner
    if (params.role === 'owner') {
      batch.update(doc(db, 'tenants', params.tenantId), {
        mobile: cleanMobile,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Seeds the first example account requested by the user:
 * फायनान्स: सुरज पवार फायनान्स, मालक: सुरज पवार, मोबाईल: 9403030164, Role: owner
 * Runs strictly on explicit user button click (never on mount).
 */
export async function seedExampleTusharTenant(ownerPin: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('कृपया लॉगिन करा.');

  // Step 1: Create Tenant & Owner (as Super Admin)
  const existing = await getTenantById(EXAMPLE_TENANT_SEED.tenantId);
  if (!existing) {
    await createTenantWithOwner({
      tenantId: EXAMPLE_TENANT_SEED.tenantId,
      ownerUserId: EXAMPLE_TENANT_SEED.ownerUserId,
      financeName: EXAMPLE_TENANT_SEED.financeName,
      ownerName: EXAMPLE_TENANT_SEED.ownerName,
      mobile: EXAMPLE_TENANT_SEED.ownerMobile,
      ownerEmail: user.email,
      pin: ownerPin,
      plan: 'monthly',
    });
  }
}

/**
 * Seeds sample customers/loans + 1 sample collector INSIDE सुरज पवार फायनान्स.
 * Runs strictly while authenticated as Tenant Owner (enforcing that Super Admin cannot write tenant ledger!).
 */
export async function seedTusharSampleLedger(collectorPin: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('कृपया लॉगिन करा.');

  const tid = EXAMPLE_TENANT_SEED.tenantId;
  const collectorId = EXAMPLE_TENANT_SEED.collectorUserId;
  const collectorPinHash = await hashPin(collectorPin);

  try {
    const batch = writeBatch(db);

    // Create sample Collection Boy in सुरज पवार फायनान्स
    batch.set(doc(db, 'users', collectorId), {
      id: collectorId,
      tenant_id: tid,
      name: EXAMPLE_TENANT_SEED.collectorName,
      mobile: EXAMPLE_TENANT_SEED.collectorMobile,
      pinHash: collectorPinHash,
      role: 'collector' as UserRole,
      status: 'active' as AccountStatus,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let totalDisbursed = 0;
    let totalCollected = 0;
    const today = getTodayIsoDate();

    for (const item of EXAMPLE_TENANT_SEED.sampleLoans) {
      const disbursedAmount = Math.round(item.fileAmount * 0.8);
      const installmentAmount =
        item.frequency === 'daily'
          ? Math.round(item.fileAmount / 100)
          : Math.round((item.fileAmount / 100) * 7);
      const dailyRate = Math.round(item.fileAmount / 100);
      const paidAmount = Math.min(item.fileAmount, dailyRate * item.completedDays);
      const assignedCollectorId = item.assignToCollector ? collectorId : '';

      totalDisbursed += disbursedAmount;
      totalCollected += paidAmount;

      batch.set(doc(db, 'customers', item.customerId), {
        id: item.customerId,
        tenant_id: tid,
        name: item.name,
        mobile: item.mobile,
        area: item.area,
        address: `${item.area}, मुख्य रस्ता`,
        assignedCollectorId,
        status: 'active',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'loans', item.loanId), {
        id: item.loanId,
        tenant_id: tid,
        customerId: item.customerId,
        customerName: item.name,
        customerMobile: item.mobile,
        customerArea: item.area,
        assignedCollectorId,
        fileAmount: item.fileAmount,
        disbursedAmount,
        frequency: item.frequency,
        installmentAmount,
        paidAmount,
        startDate: today,
        totalDays: 100,
        completedDays: item.completedDays,
        overdueDays: item.overdueDays,
        todayDue: true,
        todayPaidAmount: item.todayPaidAmount,
        lastPaymentDate: item.todayPaidAmount > 0 ? today : '',
        status: 'active',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'tenants', tid), {
      customerCount: EXAMPLE_TENANT_SEED.sampleLoans.length,
      loanCount: EXAMPLE_TENANT_SEED.sampleLoans.length,
      paymentCount: 1,
      totalDisbursed,
      totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tenants/tenant_suraj_pawar');
  }
}

// ---------- Strictly Tenant-Scoped Owner & Collector Operations ----------

export async function listTenantUsers(tenantId: string): Promise<AppUserRecord[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      where('tenant_id', '==', tenantId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCollector(params: {
  tenantId: string;
  name: string;
  mobile: string;
  email?: string;
  pin: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');
  const collectorId = makeSafeId('col');
  const pinHash = await hashPin(params.pin);
  const cleanEmail = (params.email ?? '').trim().toLowerCase();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', collectorId), {
      id: collectorId,
      tenant_id: params.tenantId,
      name: params.name.trim(),
      mobile: params.mobile.trim(),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      pinHash,
      role: 'collector' as UserRole,
      status: 'active' as AccountStatus,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (cleanEmail) {
      batch.set(doc(db, 'invites', cleanEmail), {
        email: cleanEmail,
        tenant_id: params.tenantId,
        appUserId: collectorId,
        role: 'collector',
        name: params.name.trim(),
        mobile: params.mobile.trim(),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return collectorId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${collectorId}`);
  }
}

export async function toggleCollectorStatus(
  userId: string,
  status: AccountStatus
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listTenantCustomers(
  tenantId: string,
  collectorIdFilter?: string
): Promise<CustomerRecord[]> {
  const path = 'customers';
  try {
    const constraints = [where('tenant_id', '==', tenantId)];
    if (collectorIdFilter) {
      constraints.push(where('assignedCollectorId', '==', collectorIdFilter));
    }
    const q = query(collection(db, path), ...constraints, limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomerRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTenantLoans(
  tenantId: string,
  collectorIdFilter?: string
): Promise<LoanRecord[]> {
  const path = 'loans';
  try {
    const constraints = [where('tenant_id', '==', tenantId)];
    if (collectorIdFilter) {
      constraints.push(where('assignedCollectorId', '==', collectorIdFilter));
    }
    const q = query(collection(db, path), ...constraints, limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LoanRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTenantPayments(
  tenantId: string,
  collectorIdFilter?: string
): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const constraints = [where('tenant_id', '==', tenantId)];
    if (collectorIdFilter) {
      constraints.push(where('collectedByUserId', '==', collectorIdFilter));
    }
    const q = query(collection(db, path), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTenantExpenses(tenantId: string): Promise<ExpenseRecord[]> {
  const path = 'expenses';
  try {
    const q = query(
      collection(db, path),
      where('tenant_id', '==', tenantId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExpenseRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCustomerWithLoan(params: {
  tenantId: string;
  name: string;
  mobile: string;
  area: string;
  address?: string;
  fileAmount: number;
  frequency: FrequencyType;
  assignedCollectorId: string;
  haptaConfig?: HaptaConfig;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');

  const cfg = params.haptaConfig ?? DEFAULT_HAPTA_CONFIG;
  const customerId = makeSafeId('cust');
  const loanId = makeSafeId('loan');
  const safeFileAmount = Math.round(params.fileAmount);
  const disbursedAmount = Math.max(
    1,
    Math.min(safeFileAmount, Math.round((safeFileAmount * cfg.disbursedPercent) / 100))
  );
  const dailyRate = Math.max(1, Math.round(safeFileAmount / cfg.totalDays));
  const installmentAmount = Math.max(
    1,
    Math.min(
      safeFileAmount,
      params.frequency === 'daily' ? dailyRate : dailyRate * cfg.weeklyMultiplier
    )
  );
  const cleanName = params.name.trim();
  const cleanMobile = params.mobile.trim();
  const cleanArea = params.area.trim() || 'मुख्य भाग';
  const today = getTodayIsoDate();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customers', customerId), {
      id: customerId,
      tenant_id: params.tenantId,
      name: cleanName,
      mobile: cleanMobile,
      area: cleanArea,
      address: (params.address ?? '').trim(),
      assignedCollectorId: params.assignedCollectorId,
      status: 'active',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'loans', loanId), {
      id: loanId,
      tenant_id: params.tenantId,
      customerId,
      customerName: cleanName,
      customerMobile: cleanMobile,
      customerArea: cleanArea,
      assignedCollectorId: params.assignedCollectorId,
      fileAmount: safeFileAmount,
      disbursedAmount,
      frequency: params.frequency,
      installmentAmount,
      paidAmount: 0,
      startDate: today,
      totalDays: cfg.totalDays,
      completedDays: 0,
      overdueDays: 0,
      todayDue: true,
      todayPaidAmount: 0,
      lastPaymentDate: '',
      status: 'active',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tenants', params.tenantId), {
      customerCount: increment(1),
      loanCount: increment(1),
      totalDisbursed: increment(disbursedAmount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${customerId}`);
  }
}

export async function assignCustomerToCollector(params: {
  tenantId: string;
  customerId: string;
  loanId?: string;
  collectorId: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'customers', params.customerId), {
      assignedCollectorId: params.collectorId,
      updatedAt: serverTimestamp(),
    });
    if (params.loanId) {
      batch.update(doc(db, 'loans', params.loanId), {
        assignedCollectorId: params.collectorId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${params.customerId}`);
  }
}

export async function recordLoanPayment(params: {
  loan: LoanRecord;
  amount: number;
  collectedByUserId: string;
  collectedByName: string;
  note?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');

  const { loan, amount } = params;
  const paymentId = makeSafeId('pay');
  const today = getTodayIsoDate();

  const wasPaidToday = loan.todayPaidAmount > 0;
  const basePaid = Math.max(0, loan.paidAmount - loan.todayPaidAmount);
  const updatedPaid = Math.min(loan.fileAmount, basePaid + amount);
  const diffCollected = updatedPaid - loan.paidAmount;
  const isCompleted = updatedPaid >= loan.fileAmount;
  const daysInc = wasPaidToday ? 0 : loan.frequency === 'weekly' ? 7 : 1;
  const updatedCompletedDays = isCompleted
    ? loan.totalDays
    : Math.min(loan.totalDays, loan.completedDays + daysInc);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payments', paymentId), {
      id: paymentId,
      tenant_id: loan.tenant_id,
      loanId: loan.id,
      customerId: loan.customerId,
      customerName: loan.customerName,
      collectedByUserId: params.collectedByUserId,
      collectedByName: params.collectedByName,
      amount,
      paymentDate: today,
      note: (params.note ?? '').trim(),
      status: wasPaidToday ? 'corrected' : 'recorded',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'loans', loan.id), {
      paidAmount: updatedPaid,
      todayPaidAmount: amount,
      completedDays: updatedCompletedDays,
      overdueDays: 0,
      lastPaymentDate: today,
      status: isCompleted ? 'completed' : 'active',
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tenants', loan.tenant_id), {
      paymentCount: increment(1),
      totalCollected: increment(diffCollected),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export async function addTenantExpense(params: {
  tenantId: string;
  title: string;
  amount: number;
  category: string;
  note?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');
  const expenseId = makeSafeId('exp');
  try {
    await setDoc(doc(db, 'expenses', expenseId), {
      id: expenseId,
      tenant_id: params.tenantId,
      title: params.title.trim(),
      amount: params.amount,
      category: params.category.trim(),
      expenseDate: getTodayIsoDate(),
      note: (params.note ?? '').trim(),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
  }
}

export async function deleteTenantExpense(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function switchSuperAdminPersona(params: {
  tenant_id: string;
  appUserId: string;
  role: UserRole;
  name: string;
  mobile: string;
  hasExistingProfile: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('कृपया लॉगिन करा.');
  await setMyAuthProfile({
    uid: user.uid,
    tenant_id: params.tenant_id,
    appUserId: params.appUserId,
    role: params.role,
    name: params.name,
    mobile: params.mobile,
    email: user.email,
    isNew: !params.hasExistingProfile,
  });
}

export const SUPER_ADMIN_DEFAULT_PROFILE = {
  tenant_id: PLATFORM_TENANT_ID,
  appUserId: 'user_super_admin',
  role: 'super_admin' as UserRole,
  name: 'मुख्य अ‍ॅडमिन',
  mobile: '9403030164',
};

// ---------- Owner-Only Sawkar Loan Operations ----------

export async function listTenantSawkarLoans(tenantId: string): Promise<SawkarLoanRecord[]> {
  const path = 'sawkarLoans';
  try {
    const q = query(
      collection(db, path),
      where('tenant_id', '==', tenantId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SawkarLoanRecord)
      .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTenantSawkarPayments(tenantId: string): Promise<SawkarPaymentRecord[]> {
  const path = 'sawkarPayments';
  try {
    const q = query(
      collection(db, path),
      where('tenant_id', '==', tenantId),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SawkarPaymentRecord)
      .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSawkarLoan(params: {
  tenantId: string;
  existingCustomer?: CustomerRecord | null;
  newCustomer?: {
    name: string;
    mobile: string;
    area: string;
    address?: string;
  } | null;
  principalAmount: number;
  monthlyRatePercent: number;
  durationMonths: number;
  startDate: string;
  note?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');

  const safePrincipal = Math.round(params.principalAmount);
  const safeRate = Math.round(params.monthlyRatePercent * 100) / 100;
  const safeMonths = Math.max(1, Math.min(120, Math.round(params.durationMonths)));
  const monthlyInterest = Math.min(
    safePrincipal,
    Math.max(0, Math.round(computeMonthlyInterest(safePrincipal, safeRate)))
  );
  const dailyInterest = Math.min(
    monthlyInterest,
    Math.max(0, Math.round(computeDailyInterest(safePrincipal, safeRate)))
  );
  const startDate = params.startDate || getTodayIsoDate();
  const maturityDate = addMonthsIso(startDate, safeMonths);

  const isNewCustomer = !params.existingCustomer;
  if (isNewCustomer && !params.newCustomer) {
    throw new Error('कृपया विद्यमान ग्राहक निवडा किंवा नवीन ग्राहकाची माहिती भरा.');
  }

  const customerId = isNewCustomer ? makeSafeId('cust') : params.existingCustomer!.id;
  const customerName = isNewCustomer
    ? params.newCustomer!.name.trim()
    : params.existingCustomer!.name.trim();
  const customerMobile = isNewCustomer
    ? params.newCustomer!.mobile.trim()
    : params.existingCustomer!.mobile.trim();
  const customerArea = isNewCustomer
    ? params.newCustomer!.area.trim() || 'मुख्य भाग'
    : params.existingCustomer!.area.trim() || 'मुख्य भाग';
  const loanId = makeSafeId('sawkar');

  try {
    const batch = writeBatch(db);

    if (isNewCustomer) {
      batch.set(doc(db, 'customers', customerId), {
        id: customerId,
        tenant_id: params.tenantId,
        name: customerName,
        mobile: customerMobile,
        area: customerArea,
        address: (params.newCustomer!.address ?? '').trim(),
        assignedCollectorId: '',
        status: 'active',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'sawkarLoans', loanId), {
      id: loanId,
      tenant_id: params.tenantId,
      customerId,
      customerName,
      customerMobile,
      customerArea,
      principalAmount: safePrincipal,
      monthlyRatePercent: safeRate,
      durationMonths: safeMonths,
      monthlyInterest,
      dailyInterest,
      startDate,
      maturityDate,
      interestPaid: 0,
      principalPaid: 0,
      lastPaymentDate: '',
      closedDate: '',
      note: (params.note ?? '').trim().slice(0, 240),
      status: 'active',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tenants', params.tenantId), {
      ...(isNewCustomer ? { customerCount: increment(1) } : {}),
      loanCount: increment(1),
      totalDisbursed: increment(safePrincipal),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return loanId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sawkarLoans/${loanId}`);
  }
}

export async function recordSawkarPayment(params: {
  loan: SawkarLoanRecord;
  paymentType: SawkarPaymentType;
  interestComponent: number;
  principalComponent: number;
  paymentDate: string;
  collectedByUserId: string;
  collectedByName: string;
  note?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('कृपया लॉगिन करा.');

  const { loan } = params;
  const intComp = Math.max(0, Math.round(params.interestComponent));
  const remainingPrincipal = Math.max(0, loan.principalAmount - loan.principalPaid);
  const prinComp = Math.min(remainingPrincipal, Math.max(0, Math.round(params.principalComponent)));
  const totalAmount = intComp + prinComp;

  if (totalAmount <= 0) {
    throw new Error('कृपया ₹० पेक्षा जास्त रक्कम टाका.');
  }

  const newInterestPaid = loan.interestPaid + intComp;
  const newPrincipalPaid = loan.principalPaid + prinComp;
  const isSettled =
    params.paymentType === 'settlement' || newPrincipalPaid >= loan.principalAmount;
  const paymentDate = params.paymentDate || getTodayIsoDate();
  const paymentId = makeSafeId('spay');

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'sawkarPayments', paymentId), {
      id: paymentId,
      tenant_id: loan.tenant_id,
      sawkarLoanId: loan.id,
      customerId: loan.customerId,
      customerName: loan.customerName,
      paymentType: params.paymentType,
      interestComponent: intComp,
      principalComponent: prinComp,
      amount: totalAmount,
      paymentDate,
      collectedByUserId: params.collectedByUserId,
      collectedByName: params.collectedByName,
      note: (params.note ?? '').trim().slice(0, 200),
      status: 'recorded',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'sawkarLoans', loan.id), {
      interestPaid: newInterestPaid,
      principalPaid: newPrincipalPaid,
      lastPaymentDate: paymentDate,
      ...(isSettled ? { status: 'completed', closedDate: paymentDate } : {}),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tenants', loan.tenant_id), {
      paymentCount: increment(1),
      totalCollected: increment(totalAmount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sawkarPayments/${paymentId}`);
  }
}
