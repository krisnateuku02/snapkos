import type {
  AnalysisRecord,
  CategoryBreakdownRow,
  ExpenseCategory,
  ExpenseItem,
  FinancialChatContext,
  IncomeEntry,
  MutationEntry,
  PriorityDeadlineInfo,
  PriorityExpense,
  SavingTip,
  WalletStats,
} from '../types/expense.ts';
import { EXPENSE_CATEGORIES } from '../types/expense.ts';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const absFormatted = new Intl.NumberFormat('id-ID').format(Math.abs(safe));
  return safe < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function normalizeCategory(rawCategory: unknown): ExpenseCategory {
  if (typeof rawCategory !== 'string') return 'Lainnya';
  const normalized = rawCategory.trim().toLowerCase();

  if (
    normalized.includes('jajan') ||
    normalized.includes('kopi') ||
    normalized.includes('snack') ||
    normalized.includes('boba') ||
    normalized.includes('cemilan')
  ) {
    return 'Jajan/Kopi';
  }
  if (
    normalized.includes('kebutuhan pokok') ||
    normalized.includes('pokok') ||
    normalized.includes('sabun') ||
    normalized.includes('kos') ||
    normalized.includes('listrik') ||
    normalized.includes('galon') ||
    normalized.includes('sembako') ||
    normalized.includes('groceries')
  ) {
    return 'Kebutuhan Pokok';
  }
  if (
    normalized.includes('makanan') ||
    normalized.includes('minuman') ||
    normalized.includes('makan') ||
    normalized.includes('food')
  ) {
    return 'Makanan & Minuman';
  }
  if (
    normalized.includes('transport') ||
    normalized.includes('ojek') ||
    normalized.includes('gojek') ||
    normalized.includes('grab') ||
    normalized.includes('bensin') ||
    normalized.includes('parkir') ||
    normalized.includes('kereta') ||
    normalized.includes('bus')
  ) {
    return 'Transportasi';
  }
  return 'Lainnya';
}

export function toPositiveNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function recalculateRecordTotals(items: ExpenseItem[], tips: SavingTip[]) {
  let totalExpense = 0;
  let impulsiveTotal = 0;
  let impulsiveCount = 0;

  for (const item of items) {
    const safeTotal = toPositiveNumber(item.totalPrice, 0);
    totalExpense += safeTotal;
    if (item.isImpulsive) {
      impulsiveTotal += safeTotal;
      impulsiveCount += 1;
    }
  }

  const potentialMonthlySavings = tips.reduce(
    (sum, tip) => sum + toPositiveNumber(tip.estimatedMonthlySavings, 0),
    0
  );

  return {
    totalExpense,
    impulsiveTotal,
    impulsiveCount,
    potentialMonthlySavings,
  };
}

export function computeCategoryBreakdown(items: ExpenseItem[]): CategoryBreakdownRow[] {
  const map = new Map<ExpenseCategory, { amount: number; count: number; impulsiveAmount: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    map.set(cat, { amount: 0, count: 0, impulsiveAmount: 0 });
  }

  let grandTotal = 0;
  for (const item of items) {
    const cat = normalizeCategory(item.category);
    const entry = map.get(cat)!;
    const total = toPositiveNumber(item.totalPrice, 0);
    entry.amount += total;
    entry.count += 1;
    if (item.isImpulsive) {
      entry.impulsiveAmount += total;
    }
    grandTotal += total;
  }

  return EXPENSE_CATEGORIES.map((category) => {
    const entry = map.get(category)!;
    const percentage = grandTotal > 0 ? Math.round((entry.amount / grandTotal) * 100) : 0;
    return {
      category,
      amount: entry.amount,
      count: entry.count,
      percentage,
      impulsiveAmount: entry.impulsiveAmount,
    };
  }).sort((a, b) => b.amount - a.amount);
}

export function filterExpenseItems(
  items: ExpenseItem[],
  categoryFilter: 'Semua' | ExpenseCategory,
  onlyImpulsive: boolean
): ExpenseItem[] {
  return items.filter((item) => {
    if (categoryFilter !== 'Semua' && item.category !== categoryFilter) {
      return false;
    }
    if (onlyImpulsive && !item.isImpulsive) {
      return false;
    }
    return true;
  });
}

export function aggregateHistorySummary(records: AnalysisRecord[]) {
  const allItems = records.flatMap((r) => r.items);
  const totalSpent = records.reduce((sum, r) => sum + toPositiveNumber(r.totalExpense, 0), 0);
  const totalImpulsive = records.reduce((sum, r) => sum + toPositiveNumber(r.impulsiveTotal, 0), 0);
  const totalTipsPotential = records.reduce(
    (sum, r) => sum + toPositiveNumber(r.potentialMonthlySavings, 0),
    0
  );
  const breakdown = computeCategoryBreakdown(allItems);
  const impulsiveRatio = totalSpent > 0 ? Math.round((totalImpulsive / totalSpent) * 100) : 0;

  return {
    recordCount: records.length,
    itemCount: allItems.length,
    totalSpent,
    totalImpulsive,
    impulsiveRatio,
    totalTipsPotential,
    breakdown,
  };
}

export function computeWalletStats(
  incomes: IncomeEntry[],
  records: AnalysisRecord[]
): WalletStats {
  const totalIncome = incomes.reduce((sum, inc) => sum + toPositiveNumber(inc.amount, 0), 0);
  const totalExpense = records.reduce(
    (sum, rec) => sum + toPositiveNumber(rec.totalExpense, 0),
    0
  );
  const currentBalance = totalIncome - totalExpense;
  const balancePercentOfIncome =
    totalIncome > 0 ? Math.round((currentBalance / totalIncome) * 100) : 0;

  // Fresh Rp 0 accounts (no income and no expense yet) should not show a red low/empty balance warning
  const isNegativeOrEmpty =
    (totalIncome === 0 && totalExpense > 0) || (totalIncome > 0 && currentBalance <= 0);
  const isLowBalance =
    (totalIncome > 0 && currentBalance < totalIncome * 0.2) ||
    (totalIncome === 0 && totalExpense > 0);

  return {
    totalIncome,
    totalExpense,
    currentBalance,
    balancePercentOfIncome,
    isLowBalance,
    isNegativeOrEmpty,
  };
}

export function buildMutationLedger(
  incomes: IncomeEntry[],
  records: AnalysisRecord[]
): MutationEntry[] {
  const incomeEntries: MutationEntry[] = incomes.map((inc) => ({
    id: inc.id,
    type: 'income',
    title: inc.description,
    categoryLabel: 'Uang Masuk',
    amount: toPositiveNumber(inc.amount, 0),
    createdAt: inc.createdAt,
  }));

  const expenseEntries: MutationEntry[] = records.map((rec) => {
    const breakdown = computeCategoryBreakdown(rec.items).filter((b) => b.amount > 0);
    const primaryCat = breakdown[0]?.category ?? 'Lainnya';
    const categoryLabel =
      breakdown.length > 1 ? `${primaryCat} (+${breakdown.length - 1})` : primaryCat;

    return {
      id: `mut-${rec.id}`,
      type: 'expense',
      title: rec.title,
      categoryLabel,
      amount: toPositiveNumber(rec.totalExpense, 0),
      createdAt: rec.createdAt,
      sourceRecordId: rec.id,
    };
  });

  return [...incomeEntries, ...expenseEntries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseUtcDayNumber(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(utcMs / 86400000);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const dayNum = parseUtcDayNumber(dateStr);
  if (dayNum === null) return dateStr;
  const target = new Date((dayNum + days) * 86400000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPriorityDeadlineInfo(
  dueDate: string,
  reminderDaysBefore: number,
  isPaid: boolean,
  todayDateStr: string = getLocalDateString()
): PriorityDeadlineInfo {
  const dueDay = parseUtcDayNumber(dueDate);
  const todayDay = parseUtcDayNumber(todayDateStr);
  const daysLeft = dueDay !== null && todayDay !== null ? dueDay - todayDay : 0;

  if (isPaid) {
    return {
      daysLeft,
      status: 'paid',
      badgeLabel: 'Lunas',
      shouldNotify: false,
    };
  }

  if (daysLeft < 0) {
    return {
      daysLeft,
      status: 'overdue',
      badgeLabel: `Terlewat ${Math.abs(daysLeft)} hari`,
      shouldNotify: true,
    };
  }

  if (daysLeft === 0) {
    return {
      daysLeft: 0,
      status: 'today',
      badgeLabel: 'Hari Ini',
      shouldNotify: true,
    };
  }

  const safeReminderDays = Math.min(30, Math.max(0, Math.round(reminderDaysBefore)));
  if (daysLeft <= safeReminderDays) {
    return {
      daysLeft,
      status: 'urgent',
      badgeLabel: `H-${daysLeft}`,
      shouldNotify: true,
    };
  }

  return {
    daysLeft,
    status: 'upcoming',
    badgeLabel: `H-${daysLeft}`,
    shouldNotify: false,
  };
}

export function sortPriorityExpenses(
  list: PriorityExpense[],
  todayDateStr: string = getLocalDateString()
): PriorityExpense[] {
  return [...list].sort((a, b) => {
    if (a.isPaid !== b.isPaid) {
      return a.isPaid ? 1 : -1;
    }
    const infoA = getPriorityDeadlineInfo(a.dueDate, a.reminderDaysBefore, a.isPaid, todayDateStr);
    const infoB = getPriorityDeadlineInfo(b.dueDate, b.reminderDaysBefore, b.isPaid, todayDateStr);
    if (infoA.daysLeft !== infoB.daysLeft) {
      return infoA.daysLeft - infoB.daysLeft;
    }
    return b.amount - a.amount;
  });
}

export function buildFinancialChatContext(
  incomes: IncomeEntry[],
  records: AnalysisRecord[],
  priorities: PriorityExpense[] = [],
  todayDateStr: string = getLocalDateString()
): FinancialChatContext {
  const wallet = computeWalletStats(incomes, records);
  const summary = aggregateHistorySummary(records);
  const recentImpulsiveItems = records
    .flatMap((rec) => rec.items)
    .filter((item) => item.isImpulsive)
    .slice(0, 6)
    .map((item) => ({
      name: item.name,
      totalPrice: item.totalPrice,
      category: item.category,
    }));

  const categoryTotals = summary.breakdown
    .filter((row) => row.amount > 0)
    .map((row) => ({
      category: row.category,
      amount: row.amount,
      percentage: row.percentage,
    }));

  const upcomingPriorities = sortPriorityExpenses(
    priorities.filter((p) => !p.isPaid),
    todayDateStr
  )
    .slice(0, 6)
    .map((p) => {
      const info = getPriorityDeadlineInfo(p.dueDate, p.reminderDaysBefore, p.isPaid, todayDateStr);
      return {
        title: p.title,
        amount: toPositiveNumber(p.amount, 0),
        dueDate: p.dueDate,
        daysLeft: info.daysLeft,
        statusLabel: info.badgeLabel,
      };
    });

  return {
    currentBalance: wallet.currentBalance,
    totalIncome: wallet.totalIncome,
    totalExpense: wallet.totalExpense,
    balancePercentOfIncome: wallet.balancePercentOfIncome,
    isLowBalance: wallet.isLowBalance,
    recentImpulsiveItems,
    categoryTotals,
    upcomingPriorities,
    recordCount: records.length,
  };
}

const CHAT_CONTEXT_MAX_AMOUNT = 1_000_000_000;

function boundedChatNumber(value: unknown, allowNegative = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const minimum = allowNegative ? -CHAT_CONTEXT_MAX_AMOUNT : 0;
  return Math.min(CHAT_CONTEXT_MAX_AMOUNT, Math.max(minimum, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Treat browser-supplied financial context as untrusted input.
 * The API does not use this payload for persistence or authorization.
 */
export function sanitizeFinancialChatContext(raw: unknown): FinancialChatContext | undefined {
  if (!isRecord(raw)) return undefined;

  const validCategory = (value: unknown): ExpenseCategory =>
    typeof value === 'string' && EXPENSE_CATEGORIES.includes(value as ExpenseCategory)
      ? (value as ExpenseCategory)
      : 'Lainnya';

  const recentImpulsiveItems = Array.isArray(raw.recentImpulsiveItems)
    ? raw.recentImpulsiveItems.slice(0, 6).filter(isRecord).map((item) => ({
        name: typeof item.name === 'string' ? item.name.trim().slice(0, 80) : 'Item pengeluaran',
        totalPrice: boundedChatNumber(item.totalPrice),
        category: validCategory(item.category),
      }))
    : [];

  const categoryTotals = Array.isArray(raw.categoryTotals)
    ? raw.categoryTotals.slice(0, 6).filter(isRecord).map((item) => ({
        category: validCategory(item.category),
        amount: boundedChatNumber(item.amount),
        percentage: Math.min(100, boundedChatNumber(item.percentage)),
      }))
    : [];

  const upcomingPriorities = Array.isArray(raw.upcomingPriorities)
    ? raw.upcomingPriorities.slice(0, 6).filter(isRecord).map((item) => ({
        title: typeof item.title === 'string' ? item.title.trim().slice(0, 80) : 'Tagihan',
        amount: boundedChatNumber(item.amount),
        dueDate:
          typeof item.dueDate === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(item.dueDate)
            ? item.dueDate
            : 'Tanggal tidak tersedia',
        daysLeft: Math.min(365, Math.max(-365, boundedChatNumber(item.daysLeft, true))),
        statusLabel: typeof item.statusLabel === 'string' ? item.statusLabel.slice(0, 30) : 'Status tidak tersedia',
      }))
    : [];

  return {
    currentBalance: boundedChatNumber(raw.currentBalance, true),
    totalIncome: boundedChatNumber(raw.totalIncome),
    totalExpense: boundedChatNumber(raw.totalExpense),
    balancePercentOfIncome: Math.min(100, boundedChatNumber(raw.balancePercentOfIncome)),
    isLowBalance: raw.isLowBalance === true,
    recentImpulsiveItems,
    categoryTotals,
    upcomingPriorities,
    recordCount: Math.min(10000, boundedChatNumber(raw.recordCount)),
  };
}

export interface SanitizedAiPayload {
  title: string;
  merchantName?: string;
  summaryMessage: string;
  items: ExpenseItem[];
  tips: SavingTip[];
  totalExpense: number;
  impulsiveTotal: number;
  potentialMonthlySavings: number;
}

export function sanitizeExpenseItemForFirestore(item: ExpenseItem): ExpenseItem {
  const clean: ExpenseItem = {
    id: item.id,
    name: item.name,
    quantity: Math.max(1, toPositiveNumber(item.quantity, 1)),
    unitPrice: toPositiveNumber(item.unitPrice, 0),
    totalPrice: toPositiveNumber(item.totalPrice, 0),
    category: normalizeCategory(item.category),
    isImpulsive: Boolean(item.isImpulsive),
  };
  if (typeof item.impulsiveReason === 'string' && item.impulsiveReason.trim().length > 0) {
    clean.impulsiveReason = item.impulsiveReason.trim().slice(0, 240);
  }
  return clean;
}

export function sanitizeAiAnalysisResponse(raw: unknown): SanitizedAiPayload {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items.slice(0, 100) : [];
  const rawTips = Array.isArray(obj.tips) ? obj.tips : [];

  const items: ExpenseItem[] = rawItems.map((entry, idx) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const quantity = Math.max(1, toPositiveNumber(row.quantity, 1));
    let unitPrice = toPositiveNumber(row.unitPrice, 0);
    let totalPrice = toPositiveNumber(row.totalPrice, 0);

    if (totalPrice === 0 && unitPrice > 0) {
      totalPrice = unitPrice * quantity;
    } else if (unitPrice === 0 && totalPrice > 0) {
      unitPrice = Math.round(totalPrice / quantity);
    }

    const name =
      typeof row.name === 'string' && row.name.trim().length > 0
        ? row.name.trim().slice(0, 120)
        : `Item ${idx + 1}`;

    const cleanItem: ExpenseItem = {
      id: `item-${idx + 1}-${Date.now()}`,
      name,
      quantity,
      unitPrice,
      totalPrice,
      category: normalizeCategory(row.category),
      isImpulsive: Boolean(row.isImpulsive),
    };
    if (typeof row.impulsiveReason === 'string' && row.impulsiveReason.trim().length > 0) {
      cleanItem.impulsiveReason = row.impulsiveReason.trim().slice(0, 240);
    }
    return cleanItem;
  });

  const tips: SavingTip[] = rawTips.slice(0, 3).map((entry, idx) => {
    const tip = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    return {
      id: `tip-${idx + 1}-${Date.now()}`,
      title:
        typeof tip.title === 'string' && tip.title.trim().length > 0
          ? tip.title.trim().slice(0, 120)
          : `Saran Hemat ${idx + 1}`,
      description:
        typeof tip.description === 'string' && tip.description.trim().length > 0
          ? tip.description.trim().slice(0, 300)
          : 'Pertimbangkan alternatif yang lebih ekonomis untuk kebutuhan harianmu.',
      estimatedMonthlySavings: toPositiveNumber(tip.estimatedMonthlySavings, 0),
      targetCategory: normalizeCategory(tip.targetCategory),
    };
  });

  const totals = recalculateRecordTotals(items, tips);
  const merchantName =
    typeof obj.merchantName === 'string' && obj.merchantName.trim().length > 0
      ? obj.merchantName.trim().slice(0, 100)
      : undefined;

  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 120)
      : merchantName
        ? `Belanja ${merchantName}`.slice(0, 120)
        : 'Catatan Pengeluaran Harian';

  const summaryMessage =
    typeof obj.summaryMessage === 'string' && obj.summaryMessage.trim().length > 0
      ? obj.summaryMessage.trim().slice(0, 600)
      : 'Analisis pengeluaran selesai. Cek rincian item dan peluang hematmu di bawah.';

  const payload: SanitizedAiPayload = {
    title,
    summaryMessage,
    items,
    tips,
    totalExpense: totals.totalExpense,
    impulsiveTotal: totals.impulsiveTotal,
    potentialMonthlySavings: totals.potentialMonthlySavings,
  };
  if (merchantName) {
    payload.merchantName = merchantName;
  }
  return payload;
}
