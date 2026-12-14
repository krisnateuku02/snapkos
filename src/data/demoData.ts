import type { AnalysisRecord, IncomeEntry } from '../types/expense';

export const SAMPLE_RECEIPT_IMAGE_PATH =
  '/src/assets/images/sample_receipt_kos_1797058744969.jpg';

export const SAMPLE_NOTE_TEXT =
  'Kopi susu gula aren 2x Rp 22.000, nasi padang ayam pop Rp 24.000, air mineral galon 19L Rp 21.000, ojek online ke kampus Rp 18.000, keripik kentang & cokelat Rp 19.500';

// Fresh user accounts always start at Rp 0 with zero seeded transactions
export const INITIAL_SEED_INCOMES: IncomeEntry[] = [];
export const INITIAL_SEED_RECORDS: AnalysisRecord[] = [];

export const QUICK_CHAT_PROMPTS: readonly string[] = [
  'Bestie, sisa saldoku masih aman buat makan sampai akhir bulan nggak?',
  'Cek tagihan prioritasku dong, mana yang paling mepet deadline?',
  'Jajan apa nih yang paling bikin dompetku boncos minggu ini?',
];
