import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateHistorySummary,
  buildFinancialChatContext,
  buildMutationLedger,
  computeCategoryBreakdown,
  computeWalletStats,
  filterExpenseItems,
  formatRupiah,
  normalizeCategory,
  recalculateRecordTotals,
  sanitizeAiAnalysisResponse,
} from './expenseMath';
import type { AnalysisRecord, ExpenseItem, IncomeEntry } from '../types/expense';

test('formatRupiah formats Indonesian currency cleanly', () => {
  assert.equal(formatRupiah(118500), 'Rp 118.500');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(-15000), '-Rp 15.000');
});

test('normalizeCategory maps variations to the 5 canonical SnapKos categories', () => {
  assert.equal(normalizeCategory('Jajan & Kopi'), 'Jajan/Kopi');
  assert.equal(normalizeCategory('Coffee / Snack'), 'Jajan/Kopi');
  assert.equal(normalizeCategory('Kebutuhan Pokok Kos'), 'Kebutuhan Pokok');
  assert.equal(normalizeCategory('Makanan & Minuman'), 'Makanan & Minuman');
  assert.equal(normalizeCategory('Transportasi Ojek'), 'Transportasi');
  assert.equal(normalizeCategory('Hiburan'), 'Lainnya');
});

test('recalculateRecordTotals sums total, impulsive, and monthly savings', () => {
  const items: ExpenseItem[] = [
    {
      id: '1',
      name: 'Kopi Susu',
      quantity: 2,
      unitPrice: 18000,
      totalPrice: 36000,
      category: 'Jajan/Kopi',
      isImpulsive: true,
    },
    {
      id: '2',
      name: 'Air Galon 19L',
      quantity: 1,
      unitPrice: 21000,
      totalPrice: 21000,
      category: 'Kebutuhan Pokok',
      isImpulsive: false,
    },
  ];
  const totals = recalculateRecordTotals(items, [
    {
      id: 't1',
      title: 'Seduh kopi sendiri',
      description: 'Bikin kopi bubuk di kos 3x seminggu',
      estimatedMonthlySavings: 216000,
      targetCategory: 'Jajan/Kopi',
    },
  ]);

  assert.equal(totals.totalExpense, 57000);
  assert.equal(totals.impulsiveTotal, 36000);
  assert.equal(totals.impulsiveCount, 1);
  assert.equal(totals.potentialMonthlySavings, 216000);
});

test('filterExpenseItems filters by category and impulsive flag', () => {
  const items: ExpenseItem[] = [
    {
      id: '1',
      name: 'Kopi Susu',
      quantity: 1,
      unitPrice: 20000,
      totalPrice: 20000,
      category: 'Jajan/Kopi',
      isImpulsive: true,
    },
    {
      id: '2',
      name: 'Nasi Padang',
      quantity: 1,
      unitPrice: 22000,
      totalPrice: 22000,
      category: 'Makanan & Minuman',
      isImpulsive: false,
    },
    {
      id: '3',
      name: 'Boba Brown Sugar',
      quantity: 1,
      unitPrice: 28000,
      totalPrice: 28000,
      category: 'Jajan/Kopi',
      isImpulsive: true,
    },
  ];

  assert.equal(filterExpenseItems(items, 'Jajan/Kopi', false).length, 2);
  assert.equal(filterExpenseItems(items, 'Makanan & Minuman', true).length, 0);
  assert.equal(filterExpenseItems(items, 'Semua', true).length, 2);
});

test('computeCategoryBreakdown calculates percentages accurately', () => {
  const items: ExpenseItem[] = [
    {
      id: '1',
      name: 'Nasi Warteg',
      quantity: 1,
      unitPrice: 15000,
      totalPrice: 15000,
      category: 'Makanan & Minuman',
      isImpulsive: false,
    },
    {
      id: '2',
      name: 'Es Kopi',
      quantity: 1,
      unitPrice: 15000,
      totalPrice: 15000,
      category: 'Jajan/Kopi',
      isImpulsive: true,
    },
  ];
  const breakdown = computeCategoryBreakdown(items);
  const food = breakdown.find((b) => b.category === 'Makanan & Minuman');
  const coffee = breakdown.find((b) => b.category === 'Jajan/Kopi');

  assert.equal(food?.percentage, 50);
  assert.equal(coffee?.percentage, 50);
  assert.equal(coffee?.impulsiveAmount, 15000);
});

test('sanitizeAiAnalysisResponse derives missing unit/total prices and caps tips to 3', () => {
  const sanitized = sanitizeAiAnalysisResponse({
    merchantName: 'Alfamart Senopati',
    summaryMessage: 'Cukup hemat, tapi jajan kopi bisa dikurangi.',
    items: [
      {
        name: 'Indomie Goreng',
        quantity: 3,
        unitPrice: 3500,
        totalPrice: 0,
        category: 'Makanan & Minuman',
        isImpulsive: false,
      },
      {
        name: 'Es Kopi Botol',
        quantity: 2,
        unitPrice: 0,
        totalPrice: 24000,
        category: 'kopi',
        isImpulsive: true,
        impulsiveReason: 'Bisa seduh sendiri di kos',
      },
    ],
    tips: [
      { title: 'Tip 1', description: 'Desc 1', estimatedMonthlySavings: 100000, targetCategory: 'Jajan/Kopi' },
      { title: 'Tip 2', description: 'Desc 2', estimatedMonthlySavings: 50000, targetCategory: 'Makanan & Minuman' },
      { title: 'Tip 3', description: 'Desc 3', estimatedMonthlySavings: 25000, targetCategory: 'Transportasi' },
      { title: 'Tip 4', description: 'Desc 4', estimatedMonthlySavings: 10000, targetCategory: 'Lainnya' },
    ],
  });

  assert.equal(sanitized.items[0].totalPrice, 10500);
  assert.equal(sanitized.items[1].unitPrice, 12000);
  assert.equal(sanitized.items[1].category, 'Jajan/Kopi');
  assert.equal(sanitized.totalExpense, 34500);
  assert.equal(sanitized.impulsiveTotal, 24000);
  assert.equal(sanitized.tips.length, 3);
  assert.equal(sanitized.potentialMonthlySavings, 175000);
});

test('aggregateHistorySummary aggregates across multiple records', () => {
  const records: AnalysisRecord[] = [
    {
      id: 'r1',
      title: 'Struk 1',
      createdAt: '2026-12-10T10:00:00Z',
      sourceType: 'text_note',
      summaryMessage: 'OK',
      items: [
        {
          id: 'i1',
          name: 'Kopi',
          quantity: 1,
          unitPrice: 20000,
          totalPrice: 20000,
          category: 'Jajan/Kopi',
          isImpulsive: true,
        },
      ],
      tips: [],
      totalExpense: 20000,
      impulsiveTotal: 20000,
      potentialMonthlySavings: 150000,
    },
    {
      id: 'r2',
      title: 'Struk 2',
      createdAt: '2026-12-11T10:00:00Z',
      sourceType: 'text_note',
      summaryMessage: 'OK',
      items: [
        {
          id: 'i2',
          name: 'Beras 5kg',
          quantity: 1,
          unitPrice: 80000,
          totalPrice: 80000,
          category: 'Kebutuhan Pokok',
          isImpulsive: false,
        },
      ],
      tips: [],
      totalExpense: 80000,
      impulsiveTotal: 0,
      potentialMonthlySavings: 50000,
    },
  ];

  const summary = aggregateHistorySummary(records);
  assert.equal(summary.recordCount, 2);
  assert.equal(summary.totalSpent, 100000);
  assert.equal(summary.totalImpulsive, 20000);
  assert.equal(summary.impulsiveRatio, 20);
  assert.equal(summary.totalTipsPotential, 200000);
});

test('computeWalletStats deducts expenses and detects <20% low balance threshold', () => {
  const incomes: IncomeEntry[] = [
    { id: 'inc-1', description: 'Kiriman Bulanan', amount: 1000000, createdAt: '2026-12-01T08:00:00Z' },
  ];
  const healthyRecords: AnalysisRecord[] = [
    {
      id: 'r1',
      title: 'Belanja Kos',
      createdAt: '2026-12-10T10:00:00Z',
      sourceType: 'text_note',
      summaryMessage: 'OK',
      items: [],
      tips: [],
      totalExpense: 500000,
      impulsiveTotal: 0,
      potentialMonthlySavings: 0,
    },
  ];

  const healthy = computeWalletStats(incomes, healthyRecords);
  assert.equal(healthy.totalIncome, 1000000);
  assert.equal(healthy.totalExpense, 500000);
  assert.equal(healthy.currentBalance, 500000);
  assert.equal(healthy.balancePercentOfIncome, 50);
  assert.equal(healthy.isLowBalance, false);

  const lowRecords: AnalysisRecord[] = [
    {
      ...healthyRecords[0],
      totalExpense: 850000,
    },
  ];
  const low = computeWalletStats(incomes, lowRecords);
  assert.equal(low.currentBalance, 150000);
  assert.equal(low.balancePercentOfIncome, 15);
  assert.equal(low.isLowBalance, true);
});

test('buildMutationLedger merges incomes and expenses sorted newest-first', () => {
  const incomes: IncomeEntry[] = [
    { id: 'inc-1', description: 'Kiriman Bulanan', amount: 1500000, createdAt: '2026-12-01T08:00:00Z' },
  ];
  const records: AnalysisRecord[] = [
    {
      id: 'r1',
      title: 'Struk Alfamart',
      createdAt: '2026-12-11T14:00:00Z',
      sourceType: 'receipt_image',
      summaryMessage: 'OK',
      items: [
        {
          id: 'i1',
          name: 'Kopi Susu',
          quantity: 1,
          unitPrice: 18500,
          totalPrice: 18500,
          category: 'Jajan/Kopi',
          isImpulsive: true,
        },
      ],
      tips: [],
      totalExpense: 18500,
      impulsiveTotal: 18500,
      potentialMonthlySavings: 50000,
    },
  ];

  const ledger = buildMutationLedger(incomes, records);
  assert.equal(ledger.length, 2);
  assert.equal(ledger[0].type, 'expense');
  assert.equal(ledger[0].categoryLabel, 'Jajan/Kopi');
  assert.equal(ledger[1].type, 'income');
  assert.equal(ledger[1].categoryLabel, 'Uang Masuk');
});

test('buildFinancialChatContext exposes current balance and impulsive items for AI advisor', () => {
  const incomes: IncomeEntry[] = [
    { id: 'inc-1', description: 'Kiriman', amount: 1500000, createdAt: '2026-12-01T08:00:00Z' },
  ];
  const records: AnalysisRecord[] = [
    {
      id: 'r1',
      title: 'Jajan Sore',
      createdAt: '2026-12-11T14:00:00Z',
      sourceType: 'text_note',
      summaryMessage: 'OK',
      items: [
        {
          id: 'i1',
          name: 'Boba Kekinian',
          quantity: 1,
          unitPrice: 28000,
          totalPrice: 28000,
          category: 'Jajan/Kopi',
          isImpulsive: true,
        },
      ],
      tips: [],
      totalExpense: 28000,
      impulsiveTotal: 28000,
      potentialMonthlySavings: 100000,
    },
  ];

  const ctx = buildFinancialChatContext(incomes, records);
  assert.equal(ctx.currentBalance, 1472000);
  assert.equal(ctx.recentImpulsiveItems.length, 1);
  assert.equal(ctx.recentImpulsiveItems[0].name, 'Boba Kekinian');
});
