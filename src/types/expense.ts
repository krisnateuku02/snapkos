export type ExpenseCategory =
  | 'Makanan & Minuman'
  | 'Kebutuhan Pokok'
  | 'Jajan/Kopi'
  | 'Transportasi'
  | 'Lainnya';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Makanan & Minuman',
  'Kebutuhan Pokok',
  'Jajan/Kopi',
  'Transportasi',
  'Lainnya',
] as const;

export interface ExpenseItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  category: ExpenseCategory;
  isImpulsive: boolean;
  impulsiveReason?: string;
}

export interface SavingTip {
  id: string;
  title: string;
  description: string;
  estimatedMonthlySavings: number;
  targetCategory: ExpenseCategory;
}

export type SourceType = 'receipt_image' | 'text_note' | 'combined';

export interface AnalysisRecord {
  id: string;
  title: string;
  createdAt: string;
  sourceType: SourceType;
  merchantName?: string;
  noteText?: string;
  imagePreviewUrl?: string;
  summaryMessage: string;
  items: ExpenseItem[];
  tips: SavingTip[];
  totalExpense: number;
  impulsiveTotal: number;
  potentialMonthlySavings: number;
}

export interface CategoryBreakdownRow {
  category: ExpenseCategory;
  amount: number;
  count: number;
  percentage: number;
  impulsiveAmount: number;
}

export interface IncomeEntry {
  id: string;
  description: string;
  amount: number;
  createdAt: string;
}

export interface WalletStats {
  totalIncome: number;
  totalExpense: number;
  currentBalance: number;
  balancePercentOfIncome: number;
  isLowBalance: boolean;
  isNegativeOrEmpty: boolean;
}

export interface MutationEntry {
  id: string;
  type: 'income' | 'expense';
  title: string;
  categoryLabel: string;
  amount: number;
  createdAt: string;
  sourceRecordId?: string;
}

export interface FinancialChatContext {
  currentBalance: number;
  totalIncome: number;
  totalExpense: number;
  balancePercentOfIncome: number;
  isLowBalance: boolean;
  recentImpulsiveItems: Array<{
    name: string;
    totalPrice: number;
    category: ExpenseCategory;
  }>;
  categoryTotals: Array<{
    category: ExpenseCategory;
    amount: number;
    percentage: number;
  }>;
  recordCount: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}
