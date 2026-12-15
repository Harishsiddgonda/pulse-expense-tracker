import type { Ionicons } from '@expo/vector-icons';
import type { ExpenseCategory, PaymentType, SortOrder } from './types';

export const PAYMENT_TYPES: PaymentType[] = [
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Bank Transfer',
  'Cheque',
  'Other',
];

export const CATEGORIES: ExpenseCategory[] = [
  'Travel',
  'Food',
  'Accommodation',
  'Office Supplies',
  'Software',
  'Marketing',
  'Salary',
  'Utilities',
  'Other',
];

export const SORT_OPTIONS: Array<{ value: SortOrder; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest', label: 'Highest amount' },
  { value: 'lowest', label: 'Lowest amount' },
];

export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
export const ALLOWED_RECEIPT_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export const PAYMENT_COLORS: Record<string, string> = {
  Cash: '#16A34A',
  UPI: '#5145C8',
  'Credit Card': '#D97706',
  'Debit Card': '#2563EB',
  'Bank Transfer': '#0D9488',
  Cheque: '#9333EA',
  Other: '#64748B',
};

export const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Travel: 'airplane-outline',
  Food: 'restaurant-outline',
  Accommodation: 'bed-outline',
  'Office Supplies': 'folder-open-outline',
  Software: 'laptop-outline',
  Marketing: 'megaphone-outline',
  Salary: 'people-outline',
  Utilities: 'flash-outline',
  Equipment: 'hardware-chip-outline',
  Other: 'receipt-outline',
};

export function formatMoney(amount: number): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `₹${safe.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(y, m - 1, d);
  return check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d;
}

export function formatDisplayDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr || '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getStartOfWeekDateString(now: Date = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  return getLocalDateString(start);
}

export function getCurrentMonthPrefix(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
