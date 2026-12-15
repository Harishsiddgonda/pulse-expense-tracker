export type PaymentType =
  | 'Cash'
  | 'UPI'
  | 'Credit Card'
  | 'Debit Card'
  | 'Bank Transfer'
  | 'Cheque'
  | 'Other';

export type ExpenseCategory =
  | 'Travel'
  | 'Food'
  | 'Accommodation'
  | 'Office Supplies'
  | 'Software'
  | 'Marketing'
  | 'Salary'
  | 'Utilities'
  | 'Other';

export type SortOrder = 'newest' | 'oldest' | 'highest' | 'lowest';

export type UserRole = 'admin' | 'employee';

export type User = {
  id: string | number;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt?: string;
};

export type AuthSession = {
  token: string;
  user: User;
};

export type Expense = {
  id: string | number;
  project: string;
  amount: number;
  date: string;
  paymentType: string;
  category: string;
  description: string;
  paidBy: string;
  paidFor: string;
  receipt?: string | null;
  createdById?: string | number | null;
  createdByName?: string | null;
  createdByEmail?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ExpenseInput = Omit<
  Expense,
  'id' | 'createdById' | 'createdByName' | 'createdByEmail' | 'createdAt' | 'updatedAt'
>;

export type ProjectSummary = {
  project: string;
  total: number;
  count: number;
  percentage: number;
};

export type PaymentSummary = {
  type: string;
  total: number;
  count: number;
  percentage: number;
};

export type DashboardData = {
  total: number;
  averageAmount: number;
  count: number;
  thisMonth: number;
  thisWeek: number;
  projectCount: number;
  byProject: ProjectSummary[];
  byPaymentType: PaymentSummary[];
  recent: Expense[];
};

export type StorageMode = 'local' | 'server';

export type HealthResponse = {
  ok: boolean;
  database: string;
  storage?: string;
  auth?: string;
  googleSheets?: {
    configured: boolean;
    lastSuccessAt: string | null;
    lastError: string | null;
  };
  mode?: StorageMode;
  error?: string;
};
