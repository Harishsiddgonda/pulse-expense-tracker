import {
  PAYMENT_TYPES,
  getCurrentMonthPrefix,
  getStartOfWeekDateString,
} from '../constants';
import type { DashboardData, Expense, SortOrder } from '../types';

export type ExpenseFilters = {
  search: string;
  project: string;
  category: string;
  paymentType: string;
  fromDate: string;
  toDate: string;
  createdById?: string;
  sort: SortOrder;
};

export function compareExpensesByDateDesc(a: Expense, b: Expense): number {
  const dateDiff = (b.date || '').localeCompare(a.date || '');
  if (dateDiff !== 0) return dateDiff;
  return Number(b.id || 0) - Number(a.id || 0);
}

export function computeDashboardData(items: Expense[], now: Date = new Date()): DashboardData {
  const monthPrefix = getCurrentMonthPrefix(now);
  const weekStart = getStartOfWeekDateString(now);

  let total = 0;
  let thisMonth = 0;
  let thisWeek = 0;
  const projectMap = new Map<string, { total: number; count: number }>();
  const paymentMap = new Map<string, { total: number; count: number }>();

  for (const type of PAYMENT_TYPES) {
    paymentMap.set(type, { total: 0, count: 0 });
  }

  for (const item of items) {
    const amount = Number(item.amount || 0);
    total += amount;

    if ((item.date || '').slice(0, 7) === monthPrefix) {
      thisMonth += amount;
    }
    if ((item.date || '') >= weekStart) {
      thisWeek += amount;
    }

    const projectName = (item.project || 'Unassigned').trim();
    const projEntry = projectMap.get(projectName) || { total: 0, count: 0 };
    projEntry.total += amount;
    projEntry.count += 1;
    projectMap.set(projectName, projEntry);

    const paymentType = PAYMENT_TYPES.includes(item.paymentType as typeof PAYMENT_TYPES[number])
      ? item.paymentType
      : 'Other';
    const payEntry = paymentMap.get(paymentType) || { total: 0, count: 0 };
    payEntry.total += amount;
    payEntry.count += 1;
    paymentMap.set(paymentType, payEntry);
  }

  const count = items.length;
  const averageAmount = count > 0 ? total / count : 0;

  const byProject = Array.from(projectMap.entries())
    .map(([project, stats]) => ({
      project,
      total: stats.total,
      count: stats.count,
      percentage: total > 0 ? (stats.total / total) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const byPaymentType = PAYMENT_TYPES.map((type) => {
    const stats = paymentMap.get(type) || { total: 0, count: 0 };
    return {
      type,
      total: stats.total,
      count: stats.count,
      percentage: total > 0 ? (stats.total / total) * 100 : 0,
    };
  });

  const recent = items.slice().sort(compareExpensesByDateDesc).slice(0, 5);

  return {
    total,
    averageAmount,
    count,
    thisMonth,
    thisWeek,
    projectCount: byProject.length,
    byProject,
    byPaymentType,
    recent,
  };
}

export function filterAndSortExpenses(items: Expense[], filters: ExpenseFilters): Expense[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (filters.project !== 'All' && item.project !== filters.project) return false;
    if (filters.category !== 'All' && item.category !== filters.category) return false;
    if (filters.paymentType !== 'All' && item.paymentType !== filters.paymentType) return false;
    if (filters.fromDate && item.date < filters.fromDate) return false;
    if (filters.toDate && item.date > filters.toDate) return false;
    if (filters.createdById && String(item.createdById ?? '') !== String(filters.createdById)) return false;

    if (query) {
      const haystack = [
        item.project,
        item.description,
        item.paidBy,
        item.paidFor,
        item.createdByName || '',
        item.category,
        item.paymentType,
        item.date,
        String(item.amount),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    switch (filters.sort) {
      case 'oldest': {
        const diff = (a.date || '').localeCompare(b.date || '');
        return diff !== 0 ? diff : Number(a.id || 0) - Number(b.id || 0);
      }
      case 'highest':
        return Number(b.amount || 0) - Number(a.amount || 0) || compareExpensesByDateDesc(a, b);
      case 'lowest':
        return Number(a.amount || 0) - Number(b.amount || 0) || compareExpensesByDateDesc(a, b);
      case 'newest':
      default:
        return compareExpensesByDateDesc(a, b);
    }
  });
}
