import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Check,
  ListOrdered,
  Pencil,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { IncomeEntry, WalletStats } from '../types/expense';
import { formatRupiah } from '../utils/expenseMath';

export interface UrgentPriorityAlert {
  id: string;
  title: string;
  amount: number;
  badgeLabel: string;
  isOverdue: boolean;
}

interface WalletBarProps {
  wallet: WalletStats;
  incomes: IncomeEntry[];
  urgentPriorities: UrgentPriorityAlert[];
  mutationCount: number;
  onAddIncome: (amount: number, description: string) => Promise<void> | void;
  onEditIncome: (incomeId: string, amount: number, description: string) => Promise<void> | void;
  onDeleteIncome: (incomeId: string) => Promise<void> | void;
  onOpenMutations?: () => void;
  onOpenPriorities?: () => void;
}

export function WalletBar({
  wallet,
  incomes,
  urgentPriorities,
  mutationCount,
  onAddIncome,
  onEditIncome,
  onDeleteIncome,
  onOpenMutations,
  onOpenPriorities,
}: WalletBarProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [formError, setFormError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericDigits = amountInput.replace(/[^\d]/g, '');
    const parsedAmount = Number(numericDigits);
    const trimmedDesc = descriptionInput.trim();

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1000000000) {
      setFormError('Masukkan nominal uang masuk yang valid (Rp 1 – Rp 1.000.000.000).');
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > 120) {
      setFormError('Isi keterangan uang masuk dulu (1–120 karakter, misal Kiriman Bulanan).');
      return;
    }

    await onAddIncome(Math.round(parsedAmount), trimmedDesc);
    setAmountInput('');
    setDescriptionInput('');
    setFormError('');
    setIsFormOpen(false);
  };

  const startEditingIncome = (inc: IncomeEntry) => {
    setEditingId(inc.id);
    setEditAmount(String(inc.amount));
    setEditDesc(inc.description);
    setEditError('');
  };

  const saveEditingIncome = async (incomeId: string) => {
    const parsedAmount = Number(editAmount.replace(/[^\d]/g, ''));
    const trimmedDesc = editDesc.trim();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1000000000) {
      setEditError('Nominal harus valid (> Rp 0).');
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > 120) {
      setEditError('Keterangan tidak boleh kosong (maks 120 karakter).');
      return;
    }
    await onEditIncome(incomeId, Math.round(parsedAmount), trimmedDesc);
    setEditingId(null);
    setEditError('');
  };

  const isCritical = wallet.isNegativeOrEmpty;
  const isWarning = wallet.isLowBalance && !isCritical;
  const hasOverduePriority = urgentPriorities.some((p) => p.isOverdue);

  return (
    <section
      aria-label="Manajemen Saldo Dompet"
      className="bg-white border border-[#EFE2DD] rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isCritical
                  ? 'bg-rose-100 text-rose-700'
                  : isWarning
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-[#F5F0FF] text-[#7C4DFF]'
              }`}
            >
              <Wallet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                  Saldo Dompet Saat Ini
                </span>
                {wallet.isLowBalance && (
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      isCritical ? 'text-rose-700' : 'text-amber-700'
                    }`}
                  >
                    · {isCritical ? 'Habis' : 'Menipis'}
                  </span>
                )}
              </div>
              <p
                data-testid="current-balance"
                className={`mt-0.5 text-xl sm:text-2xl font-bold font-mono-tabular whitespace-nowrap ${
                  isCritical
                    ? 'text-rose-700'
                    : isWarning
                      ? 'text-amber-700'
                      : 'text-[#111216]'
                }`}
              >
                {formatRupiah(wallet.currentBalance)}
              </p>
            </div>
          </div>

          <div className="sm:border-l sm:border-slate-100 sm:pl-6 flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap block">
                Total Uang Masuk
              </span>
              <p
                data-testid="total-income"
                className="mt-0.5 text-lg sm:text-xl font-bold text-emerald-700 font-mono-tabular whitespace-nowrap"
              >
                {formatRupiah(wallet.totalIncome)}
              </p>
            </div>
          </div>

          <div className="sm:border-l sm:border-slate-100 sm:pl-6 flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFF3EE] text-[#D96B84] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap block">
                Total Pengeluaran
              </span>
              <p
                data-testid="total-expense"
                className="mt-0.5 text-lg sm:text-xl font-bold text-[#111216] font-mono-tabular whitespace-nowrap"
              >
                {formatRupiah(wallet.totalExpense)}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              setIsFormOpen((prev) => !prev);
              setIsManageOpen(false);
              setFormError('');
            }}
            aria-expanded={isFormOpen}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#111216] hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
          >
            <span>+ Tambah Uang Masuk</span>
          </button>

          {incomes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsManageOpen((prev) => !prev);
                setIsFormOpen(false);
                setEditingId(null);
              }}
              aria-expanded={isManageOpen}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#7C4DFF] bg-[#F5F0FF] hover:bg-[#EAE0FF] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Uang Masuk ({incomes.length})</span>
            </button>
          )}

          {onOpenMutations && (
            <button
              type="button"
              onClick={onOpenMutations}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-[#FFF6F3] hover:bg-[#FCECE7] border border-[#EFE2DD] rounded-xl transition-colors whitespace-nowrap shrink-0 sm:ml-auto"
            >
              <ListOrdered className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rekap Mutasi ({mutationCount})</span>
            </button>
          )}
        </div>
      </div>

      {urgentPriorities.length > 0 && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm ${
            hasOverduePriority
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <BellRing className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>Pengingat Tagihan Prioritas:</strong>{' '}
              {urgentPriorities
                .slice(0, 2)
                .map((p) => `${p.title} (${formatRupiah(p.amount)} · ${p.badgeLabel})`)
                .join(', ')}
              {urgentPriorities.length > 2
                ? ` +${urgentPriorities.length - 2} lainnya`
                : ''}
            </span>
          </div>
          {onOpenPriorities && (
            <button
              type="button"
              onClick={onOpenPriorities}
              className="text-xs font-semibold underline shrink-0 self-start sm:self-auto"
            >
              Kelola Prioritas
            </button>
          )}
        </div>
      )}

      {wallet.isLowBalance && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 flex items-start sm:items-center gap-2.5 text-xs sm:text-sm ${
            isCritical
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <span>
            {isCritical ? (
              <>
                <strong>Peringatan Saldo Habis:</strong> Pengeluaranmu sudah melampaui uang masuk. Segera tambah pemasukan atau rem pengeluaran hari ini.
              </>
            ) : (
              <>
                <strong>Peringatan Saldo Menipis:</strong> Sisa saldo tinggal{' '}
                <span className="font-mono-tabular font-semibold">
                  {wallet.balancePercentOfIncome}%
                </span>
                {' '}(di bawah 20% dari total uang masuk). Kurangi jajan impulsif biar aman sampai akhir bulan.
              </>
            )}
          </span>
        </div>
      )}

      {isManageOpen && incomes.length > 0 && (
        <div className="border-t border-slate-100 pt-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-700">
              Daftar Uang Masuk (Klik Edit jika ada salah input)
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsManageOpen(false);
                setEditingId(null);
              }}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Tutup
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-[#EFE2DD] rounded-xl bg-[#FFF9F7]">
            {incomes.map((inc) => {
              const isEditing = editingId === inc.id;
              return (
                <div
                  key={inc.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                >
                  {isEditing ? (
                    <div className="w-full space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          aria-label="Edit nominal uang masuk"
                          className="sm:col-span-4 rounded-lg border border-[#E5D7D2] bg-white px-2.5 py-1.5 text-sm font-mono-tabular text-[#111216]"
                        />
                        <input
                          type="text"
                          maxLength={120}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          aria-label="Edit keterangan uang masuk"
                          className="sm:col-span-5 rounded-lg border border-[#E5D7D2] bg-white px-2.5 py-1.5 text-sm text-[#111216]"
                        />
                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void saveEditingIncome(inc.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#111216] rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Simpan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditError('');
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-700 bg-white border border-slate-200 rounded-lg"
                            aria-label="Batal edit"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {editError && (
                        <p role="alert" className="text-xs text-rose-700 font-medium">
                          {editError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111216] truncate">
                          {inc.description}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(inc.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold text-emerald-700 font-mono-tabular">
                          +{formatRupiah(inc.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditingIncome(inc)}
                          aria-label={`Edit pemasukan ${inc.description}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#7C4DFF] bg-white hover:bg-[#F5F0FF] border border-[#E5D7D2] rounded-lg"
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteIncome(inc.id)}
                          aria-label={`Hapus pemasukan ${inc.description}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isFormOpen && (
        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="border-t border-slate-100 pt-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label
                htmlFor="income-amount-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nominal Uang Masuk (Rp)
              </label>
              <input
                id="income-amount-input"
                type="number"
                inputMode="numeric"
                min={1}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Contoh: 1500000"
                className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="income-desc-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Keterangan
              </label>
              <input
                id="income-desc-input"
                type="text"
                maxLength={120}
                value={descriptionInput}
                onChange={(e) => {
                  setDescriptionInput(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Kiriman Bulanan, Gaji Part-time, atau Bonus"
                className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
              />
            </div>

            <div className="sm:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] hover:opacity-95 rounded-xl transition-opacity whitespace-nowrap"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setFormError('');
                }}
                className="px-3 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
              >
                Batal
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Isi cepat keterangan:</span>
            {['Kiriman Bulanan', 'Gaji Part-time', 'Bonus'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDescriptionInput(preset)}
                className="px-2.5 py-1 rounded-lg bg-[#FFF6F3] hover:bg-[#FCECE7] border border-[#EFE2DD] text-slate-700 font-medium transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {formError}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
