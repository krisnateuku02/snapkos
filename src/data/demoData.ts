import type { AnalysisRecord, IncomeEntry } from '../types/expense';

export const SAMPLE_RECEIPT_IMAGE_PATH =
  '/src/assets/images/sample_receipt_kos_1797058744969.jpg';

export const SAMPLE_NOTE_TEXT =
  'Kopi susu gula aren 2x Rp 22.000, nasi padang ayam pop Rp 24.000, air mineral galon 19L Rp 21.000, ojek online ke kampus Rp 18.000, keripik kentang & cokelat Rp 19.500';

export const DEMO_INCOME_AMOUNT = 1500000;

export const INITIAL_SEED_INCOMES: IncomeEntry[] = [
  {
    id: 'seed-income-1',
    description: 'Uang Saku Awal Kos',
    amount: 250000,
    createdAt: '2026-12-09T09:00:00.000Z',
  },
];

export const QUICK_CHAT_PROMPTS: readonly string[] = [
  'Sisa uangku cukup buat makan sampai akhir bulan nggak?',
  'Gimana cara ngatur sisa saldoku?',
  'Pengeluaran apa yang paling bikin boros dan perlu dikurangi?',
];

export const INITIAL_SEED_RECORDS: AnalysisRecord[] = [
  {
    id: 'seed-alfamart-kos',
    title: 'Struk Belanja Alfamart Kos',
    createdAt: '2026-12-11T14:38:00.000Z',
    sourceType: 'receipt_image',
    merchantName: 'Alfamart Rawa Barat',
    imagePreviewUrl: SAMPLE_RECEIPT_IMAGE_PATH,
    summaryMessage:
      'Belanja bulanan kosmu sudah fokus di kebutuhan pokok, cuma kopi sachet dan roti siap makan masih bisa dibuat lebih hemat.',
    items: [
      {
        id: 'seed-1-1',
        name: "Kopi Susu ABC 5's",
        quantity: 1,
        unitPrice: 18500,
        totalPrice: 18500,
        category: 'Jajan/Kopi',
        isImpulsive: true,
        impulsiveReason: 'Bisa diganti kopi bubuk tubruk atau seduhan sendiri yang jauh lebih murah per cangkir.',
      },
      {
        id: 'seed-1-2',
        name: 'Air Mineral Galon 19L',
        quantity: 1,
        unitPrice: 25000,
        totalPrice: 25000,
        category: 'Kebutuhan Pokok',
        isImpulsive: false,
      },
      {
        id: 'seed-1-3',
        name: 'Mie Instan Indomie Goreng',
        quantity: 3,
        unitPrice: 3500,
        totalPrice: 10500,
        category: 'Makanan & Minuman',
        isImpulsive: false,
      },
      {
        id: 'seed-1-4',
        name: 'Roti Tawar Sari Roti',
        quantity: 1,
        unitPrice: 16000,
        totalPrice: 16000,
        category: 'Makanan & Minuman',
        isImpulsive: false,
      },
      {
        id: 'seed-1-5',
        name: 'Sabun Mandi Lifebuoy',
        quantity: 2,
        unitPrice: 10000,
        totalPrice: 20000,
        category: 'Kebutuhan Pokok',
        isImpulsive: false,
      },
      {
        id: 'seed-1-6',
        name: 'Kecap Manis Bango',
        quantity: 1,
        unitPrice: 14500,
        totalPrice: 14500,
        category: 'Kebutuhan Pokok',
        isImpulsive: false,
      },
      {
        id: 'seed-1-7',
        name: 'Gula Pasir 1kg',
        quantity: 1,
        unitPrice: 14000,
        totalPrice: 14000,
        category: 'Kebutuhan Pokok',
        isImpulsive: false,
      },
    ],
    tips: [
      {
        id: 'tip-1-1',
        title: 'Ganti air galon bermerek dengan isi ulang RO terpercaya',
        description:
          'Isi ulang galon di depot RO bersih dekat kos sekitar Rp 6.000 dibanding Rp 25.000 galon bermerek.',
        estimatedMonthlySavings: 76000,
        targetCategory: 'Kebutuhan Pokok',
      },
      {
        id: 'tip-1-2',
        title: 'Beli kopi bubuk kiloan atau sachet isi 10 di toko grosir',
        description:
          'Menyeduh kopi bubuk sendiri dengan gula pasir yang sudah kamu beli bisa memangkas biaya ngopi hingga setengahnya.',
        estimatedMonthlySavings: 45000,
        targetCategory: 'Jajan/Kopi',
      },
    ],
    totalExpense: 118500,
    impulsiveTotal: 18500,
    potentialMonthlySavings: 121000,
  },
  {
    id: 'seed-catatan-harian',
    title: 'Catatan Pengeluaran Harian',
    createdAt: '2026-12-10T19:15:00.000Z',
    sourceType: 'text_note',
    noteText:
      'Kopi susu kekinian 2x Rp 44.000, makan siang nasi warteg Rp 17.000, ojek online PP Rp 26.000, gorengan & es teh sore Rp 12.000',
    summaryMessage:
      'Pengeluaran makan pokokmu sudah irit di warteg, tapi jajan kopi susu dua kali sehari langsung menyedot hampir separuh bujet harianmu.',
    items: [
      {
        id: 'seed-2-1',
        name: 'Kopi Susu Kekinian',
        quantity: 2,
        unitPrice: 22000,
        totalPrice: 44000,
        category: 'Jajan/Kopi',
        isImpulsive: true,
        impulsiveReason: 'Beli 2 gelas kopi kafe dalam sehari termasuk jajan impulsif yang boros.',
      },
      {
        id: 'seed-2-2',
        name: 'Nasi Warteg Ayam + Sayur',
        quantity: 1,
        unitPrice: 17000,
        totalPrice: 17000,
        category: 'Makanan & Minuman',
        isImpulsive: false,
      },
      {
        id: 'seed-2-3',
        name: 'Ojek Online Pulang Pergi',
        quantity: 2,
        unitPrice: 13000,
        totalPrice: 26000,
        category: 'Transportasi',
        isImpulsive: false,
      },
      {
        id: 'seed-2-4',
        name: 'Gorengan & Es Teh Sore',
        quantity: 1,
        unitPrice: 12000,
        totalPrice: 12000,
        category: 'Jajan/Kopi',
        isImpulsive: true,
        impulsiveReason: 'Camilan sore rutin bisa diganti buah potong atau bikin teh sendiri di kos.',
      },
    ],
    tips: [
      {
        id: 'tip-2-1',
        title: 'Batasi kopi kafe jadi 2x seminggu & bawa tumbler dari kos',
        description:
          'Sisihkan jatah kopi susu kekinian hanya untuk akhir pekan, sisanya seduh kopi susu sendiri di tumbler.',
        estimatedMonthlySavings: 480000,
        targetCategory: 'Jajan/Kopi',
      },
      {
        id: 'tip-2-2',
        title: 'Gunakan paket langganan transportasi atau TransJakarta/KRL',
        description:
          'Untuk rute rutin yang terjangkau transportasi umum atau langganan voucher ojek, ongkos harian bisa turun 30%.',
        estimatedMonthlySavings: 156000,
        targetCategory: 'Transportasi',
      },
    ],
    totalExpense: 99000,
    impulsiveTotal: 56000,
    potentialMonthlySavings: 636000,
  },
];
