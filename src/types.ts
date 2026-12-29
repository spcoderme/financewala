import { Timestamp } from 'firebase/firestore';

export type FrequencyType = 'daily' | 'weekly';
export type TodayStatus = 'paid' | 'pending' | 'overdue';
export type CollectionFilter = 'all' | 'pending' | 'paid' | 'overdue';

export type PlanType = 'trial_14' | 'monthly' | 'yearly';
export type UserRole = 'super_admin' | 'owner' | 'collector';
export type AccountStatus = 'active' | 'blocked';

export interface HaptaConfig {
  planTitle: string;
  disbursedPercent: number;
  totalDays: number;
  weeklyMultiplier: number;
  allowedFrequencies: FrequencyType[];
  minFileAmount: number;
  maxFileAmount: number;
}

export interface TenantRecord {
  id: string;
  financeName: string;
  ownerName: string;
  mobile: string;
  ownerEmail?: string;
  plan: PlanType;
  expiresAt: Timestamp;
  status: AccountStatus;
  haptaConfig?: HaptaConfig;
  customerCount?: number;
  loanCount?: number;
  paymentCount?: number;
  totalDisbursed?: number;
  totalCollected?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AppUserRecord {
  id: string;
  tenant_id: string;
  name: string;
  mobile: string;
  email?: string;
  pinHash: string;
  role: UserRole;
  status: AccountStatus;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuthProfileRecord {
  uid: string;
  tenant_id: string;
  appUserId: string;
  role: UserRole;
  name: string;
  mobile: string;
  email: string;
  updatedAt?: Timestamp;
}

export interface InviteRecord {
  email: string;
  tenant_id: string;
  appUserId: string;
  role: 'owner' | 'collector';
  name: string;
  mobile: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface CustomerRecord {
  id: string;
  tenant_id: string;
  name: string;
  mobile: string;
  area: string;
  address?: string;
  assignedCollectorId: string;
  status: 'active' | 'completed';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LoanRecord {
  id: string;
  tenant_id: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerArea: string;
  assignedCollectorId: string;
  fileAmount: number;
  disbursedAmount: number;
  frequency: FrequencyType;
  installmentAmount: number;
  paidAmount: number;
  startDate: string;
  totalDays: number;
  completedDays: number;
  overdueDays: number;
  todayDue: boolean;
  todayPaidAmount: number;
  lastPaymentDate?: string;
  status: 'active' | 'completed';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  tenant_id: string;
  loanId: string;
  customerId: string;
  customerName: string;
  collectedByUserId: string;
  collectedByName: string;
  amount: number;
  paymentDate: string;
  note?: string;
  status: 'recorded' | 'corrected';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  tenant_id: string;
  title: string;
  amount: number;
  category: string;
  expenseDate: string;
  note?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type SawkarPaymentType = 'interest' | 'principal' | 'settlement';

export interface SawkarLoanRecord {
  id: string;
  tenant_id: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerArea: string;
  principalAmount: number;
  monthlyRatePercent: number;
  durationMonths: number;
  monthlyInterest: number;
  dailyInterest: number;
  startDate: string;
  maturityDate: string;
  interestPaid: number;
  principalPaid: number;
  lastPaymentDate?: string;
  closedDate?: string;
  note?: string;
  status: 'active' | 'completed';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SawkarPaymentRecord {
  id: string;
  tenant_id: string;
  sawkarLoanId: string;
  customerId: string;
  customerName: string;
  paymentType: SawkarPaymentType;
  interestComponent: number;
  principalComponent: number;
  amount: number;
  paymentDate: string;
  collectedByUserId: string;
  collectedByName: string;
  note?: string;
  status: 'recorded' | 'corrected';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SawkarScheduleRow {
  key: string;
  label: string;
  fromDate: string;
  toDate: string;
  days: number;
  principalBase: number;
  interestAmount: number;
  isExtraDays: boolean;
  isPastMaturity: boolean;
  isUpcoming: boolean;
}

export interface SawkarLoanSummary {
  principalAmount: number;
  remainingPrincipal: number;
  monthlyRatePercent: number;
  durationMonths: number;
  startDate: string;
  maturityDate: string;
  asOfDate: string;
  initialMonthlyInterest: number;
  currentMonthlyInterest: number;
  initialDailyInterest: number;
  currentDailyInterest: number;
  totalElapsedDays: number;
  completedMonths: number;
  extraDays: number;
  overdueDaysAfterMaturity: number;
  daysLeftToMaturity: number;
  isOverdueBeyondMaturity: boolean;
  totalInterestAccrued: number;
  interestPaid: number;
  principalPaid: number;
  totalPaid: number;
  interestDue: number;
  principalDue: number;
  totalPayableNow: number;
  expectedMaturityInterest: number;
  expectedMaturityTotal: number;
  schedule: SawkarScheduleRow[];
}

export interface DashboardSummary {
  todayCollected: number;
  todayTarget: number;
  todayPending: number;
  todayPendingCount: number;
  todayPaidCount: number;
  todayOverdueCount: number;
  totalOutstanding: number;
  totalCustomers: number;
  activeCustomers: number;
  completedCustomers: number;
  monthProfit: number;
  collectionPercent: number;
}
