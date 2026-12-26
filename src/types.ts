import { Timestamp } from 'firebase/firestore';

export type FrequencyType = 'daily' | 'weekly';
export type TodayStatus = 'paid' | 'pending' | 'overdue';
export type CollectionFilter = 'all' | 'pending' | 'paid' | 'overdue';

export type PlanType = 'trial_14' | 'monthly' | 'yearly';
export type UserRole = 'super_admin' | 'owner' | 'collector';
export type AccountStatus = 'active' | 'blocked';

export interface TenantRecord {
  id: string;
  financeName: string;
  ownerName: string;
  mobile: string;
  ownerEmail?: string;
  plan: PlanType;
  expiresAt: Timestamp;
  status: AccountStatus;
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
