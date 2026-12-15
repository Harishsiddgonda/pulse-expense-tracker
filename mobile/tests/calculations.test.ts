import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDashboardData, filterAndSortExpenses } from '../src/utils/calculations';
import { formatMoney, getLocalDateString, isValidDateString } from '../src/constants';
import type { Expense } from '../src/types';

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 1,
    project: 'Apollo Office',
    amount: 1200,
    date: '2026-12-14',
    paymentType: 'UPI',
    category: 'Office Supplies',
    description: 'Stationery bundle',
    paidBy: 'Aarav',
    paidFor: 'Admin Team',
    createdById: 10,
    createdByName: 'Aarav',
    receipt: 'http://localhost:4000/uploads/r1.jpg',
  },
  {
    id: 2,
    project: 'Apollo Office',
    amount: 800,
    date: '2026-12-15',
    paymentType: 'Cash',
    category: 'Food',
    description: 'Team lunch',
    paidBy: 'Meera',
    paidFor: 'Apollo Team',
    createdById: 20,
    createdByName: 'Meera',
    receipt: null,
  },
  {
    id: 3,
    project: 'Cloud Migration',
    amount: 3000,
    date: '2026-11-20',
    paymentType: 'Credit Card',
    category: 'Software',
    description: 'Cloud hosting renewal',
    paidBy: 'Vikram',
    paidFor: 'Infrastructure',
    receipt: null,
  },
];

test('constants date and money helpers behave accurately', () => {
  assert.equal(isValidDateString('2026-12-15'), true);
  assert.equal(isValidDateString('2026-02-30'), false);
  assert.equal(formatMoney(12500), '₹12,500');
  assert.match(getLocalDateString(new Date(2026, 11, 15)), /^2026-12-15$/);
});

test('computeDashboardData calculates accurate totals, averages, percentages, and breakdowns', () => {
  const now = new Date(2026, 11, 15, 11, 0, 0); // Dec 15, 2026 (Tuesday)
  const dash = computeDashboardData(SAMPLE_EXPENSES, now);

  assert.equal(dash.total, 5000);
  assert.equal(dash.count, 3);
  assert.equal(dash.projectCount, 2);
  assert.equal(Math.round(dash.averageAmount * 100) / 100, 1666.67);
  assert.equal(dash.thisMonth, 2000);
  assert.equal(dash.thisWeek, 2000);

  assert.equal(dash.byProject[0].project, 'Cloud Migration');
  assert.equal(dash.byProject[0].percentage, 60);
  assert.equal(dash.byProject[1].project, 'Apollo Office');
  assert.equal(dash.byProject[1].percentage, 40);

  assert.equal(dash.byPaymentType.length, 7);
  const upi = dash.byPaymentType.find((p) => p.type === 'UPI');
  assert.equal(upi?.total, 1200);
  assert.equal(dash.recent[0].id, 2);
});

test('filterAndSortExpenses filters by search, project, category, paymentType, date range, and sorts', () => {
  const filtered = filterAndSortExpenses(SAMPLE_EXPENSES, {
    search: 'apollo',
    project: 'Apollo Office',
    category: 'All',
    paymentType: 'All',
    fromDate: '2026-12-14',
    toDate: '2026-12-15',
    sort: 'oldest',
  });

  assert.equal(filtered.length, 2);
  assert.equal(filtered[0].id, 1);
  assert.equal(filtered[1].id, 2);

  const byCat = filterAndSortExpenses(SAMPLE_EXPENSES, {
    search: '',
    project: 'All',
    category: 'Software',
    paymentType: 'Credit Card',
    fromDate: '',
    toDate: '',
    sort: 'highest',
  });
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].id, 3);

  const byCreator = filterAndSortExpenses(SAMPLE_EXPENSES, {
    search: '',
    project: 'All',
    category: 'All',
    paymentType: 'All',
    fromDate: '',
    toDate: '',
    createdById: '20',
    sort: 'newest',
  });
  assert.equal(byCreator.length, 1);
  assert.equal(byCreator[0].id, 2);
});
