import { DashboardSummary, LoanRecord, TodayStatus } from '../types';

export function getTodayStatus(loan: LoanRecord): TodayStatus {
  if (loan.todayPaidAmount > 0) return 'paid';
  if (loan.overdueDays > 0) return 'overdue';
  return 'pending';
}

export function getRemainingBalance(loan: LoanRecord): number {
  return Math.max(0, loan.fileAmount - loan.paidAmount);
}

export function calculateDashboardSummary(
  loans: LoanRecord[],
  totalCustomerCount: number
): DashboardSummary {
  const active = loans.filter((l) => l.status === 'active');
  const completed = loans.filter((l) => l.status === 'completed');

  const todayDueList = loans.filter(
    (l) => l.todayDue && (l.status === 'active' || l.todayPaidAmount > 0)
  );

  let todayCollected = 0;
  let todayTarget = 0;
  let todayPendingCount = 0;
  let todayPaidCount = 0;
  let todayOverdueCount = 0;

  for (const loan of todayDueList) {
    todayTarget += loan.installmentAmount;
    todayCollected += loan.todayPaidAmount;
    const status = getTodayStatus(loan);
    if (status === 'paid') {
      todayPaidCount += 1;
    } else if (status === 'overdue') {
      todayOverdueCount += 1;
      todayPendingCount += 1;
    } else {
      todayPendingCount += 1;
    }
  }

  const todayPending = Math.max(0, todayTarget - todayCollected);
  const totalOutstanding = active.reduce((sum, l) => sum + getRemainingBalance(l), 0);

  // Profit = fileAmount - disbursedAmount (20% margin)
  const monthProfit = loans.reduce(
    (sum, l) => sum + Math.max(0, l.fileAmount - l.disbursedAmount),
    0
  );

  const collectionPercent =
    todayTarget > 0 ? Math.min(100, Math.round((todayCollected / todayTarget) * 100)) : 0;

  return {
    todayCollected,
    todayTarget,
    todayPending,
    todayPendingCount,
    todayPaidCount,
    todayOverdueCount,
    totalOutstanding,
    totalCustomers: totalCustomerCount,
    activeCustomers: active.length,
    completedCustomers: completed.length,
    monthProfit,
    collectionPercent,
  };
}

/**
 * First example tenant details requested by the user:
 * फायनान्स: तुषार जाधव फायनान्स, मालक: तुषार जाधव, मोबाईल: 9158085085, Role: owner
 */
export const EXAMPLE_TENANT_SEED = {
  tenantId: 'tenant_tushar_jadhav',
  ownerUserId: 'user_tushar_owner',
  collectorUserId: 'user_ravi_collector',
  financeName: 'तुषार जाधव फायनान्स',
  ownerName: 'तुषार जाधव',
  ownerMobile: '9158085085',
  collectorName: 'रवी कांबळे',
  collectorMobile: '9822001122',
  sampleLoans: [
    {
      customerId: 'cust_tj_1',
      loanId: 'loan_tj_1',
      name: 'राजेश पाटील',
      mobile: '9822145670',
      area: 'मार्केट यार्ड',
      fileAmount: 100000,
      frequency: 'daily' as const,
      completedDays: 42,
      todayPaidAmount: 0,
      overdueDays: 0,
      assignToCollector: true,
    },
    {
      customerId: 'cust_tj_2',
      loanId: 'loan_tj_2',
      name: 'अमोल देशमुख',
      mobile: '9765432109',
      area: 'स्टेशन रोड',
      fileAmount: 200000,
      frequency: 'weekly' as const,
      completedDays: 28,
      todayPaidAmount: 0,
      overdueDays: 0,
      assignToCollector: false,
    },
    {
      customerId: 'cust_tj_3',
      loanId: 'loan_tj_3',
      name: 'सुनीता गायकवाड',
      mobile: '9921087654',
      area: 'शिवाजी नगर',
      fileAmount: 50000,
      frequency: 'daily' as const,
      completedDays: 83,
      todayPaidAmount: 0,
      overdueDays: 2,
      assignToCollector: true,
    },
    {
      customerId: 'cust_tj_4',
      loanId: 'loan_tj_4',
      name: 'विजय कदम',
      mobile: '9422556677',
      area: 'गांधी चौक',
      fileAmount: 100000,
      frequency: 'weekly' as const,
      completedDays: 14,
      todayPaidAmount: 0,
      overdueDays: 3,
      assignToCollector: false,
    },
    {
      customerId: 'cust_tj_5',
      loanId: 'loan_tj_5',
      name: 'संतोष शिंदे',
      mobile: '9604567890',
      area: 'लक्ष्मी रोड',
      fileAmount: 50000,
      frequency: 'daily' as const,
      completedDays: 69,
      todayPaidAmount: 500,
      overdueDays: 0,
      assignToCollector: true,
    },
  ],
};
