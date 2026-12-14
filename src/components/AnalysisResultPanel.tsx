import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Receipt,
  Trash2,
} from 'lucide-react';
import {
  AnalysisRecord,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
} from '../types/expense';
import {
  computeCategoryBreakdown,
  filterExpenseItems,
  formatRupiah,
  recalculateRecordTotals,
} from '../utils/expenseMath';

interface AnalysisResultPanelProps {
  record: AnalysisRecord | null;
  isAnalyzing: boolean;
  errorMessage: string;
  onDismissError: () => void;
  onToggleImpulsive: (recordId: string, itemId: string) => void;
  onDeleteItem: (recordId: string, itemId: string) => void;
  onLoadDemo: () => void;
}

export function AnalysisResultPanel({
  record,
  isAnalyzing,
  errorMessage,
  onDismissError,
  onToggleImpulsive,
  onDeleteItem,
  onLoadDemo,
}: AnalysisResultPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | ExpenseCategory>('Semua');
  const [onlyImpulsive, setOnlyImpulsive] = useState(false);
  const [copied, setCopied] = useState(false);

  // Reset filters whenever the user switches to a different record or creates a new one
  useEffect(() => {
    setCategoryFilter('Semua');
    setOnlyImpulsive(false);
  }, [record?.id]);

  const filteredItems = useMemo(() => {
    if (!record) return [];
    return filterExpenseItems(record.items, categoryFilter, onlyImpulsive);
  }, [record, categoryFilter, onlyImpulsive]);

  const totals = useMemo(() => {
    if (!record) {
      return {
        totalExpense: 0,
        impulsiveTotal: 0,
        impulsiveCount: 0,
        potentialMonthlySavings: 0,
      };
    }
    return recalculateRecordTotals(record.items, record.tips);
  }, [record]);

  const breakdown = useMemo(() => {
    if (!record) return [];
    return computeCategoryBreakdown(record.items);
  }, [record]);

  const handleCopySummary = async () => {
    if (!record) return;
    const lines = [
      `SnapKos — ${record.title}`,
      `Total: ${formatRupiah(totals.totalExpense)}`,
      `Pengeluaran Bisa Dihemat: ${formatRupiah(totals.impulsiveTotal)}`,
      `Potensi Hemat / Bulan: ${formatRupiah(totals.potentialMonthlySavings)}`,
      '',
      'Rincian Item:',
      ...record.items.map(
        (item) =>
          `- ${item.name} (${item.quantity}x) · ${item.category} · ${formatRupiah(item.totalPrice)}${
            item.isImpulsive ? ' [Bisa Dihemat]' : ''
          }`
      ),
      '',
      'Saran Hemat:',
      ...record.tips.map(
        (tip, i) =>
          `${i + 1}. ${tip.title} (Hemat ~${formatRupiah(tip.estimatedMonthlySavings)}/bln)`
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard might be restricted in some headless contexts
    }
  };

  if (isAnalyzing) {
    return (
      <section
        aria-label="Memuat hasil analisis"
        className="bg-white border border-[#EFE2DD] rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5"
      >
        <div className="bg-[#111216] p-6 space-y-3 animate-pulse">
          <div className="h-5 w-48 bg-white/15 rounded" />
          <div className="h-10 w-full bg-white/10 rounded-lg" />
        </div>
        <div className="p-6 space-y-6 animate-pulse">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="p-3 rounded-lg bg-slate-50 space-y-2">
                <div className="h-3 w-20 bg-slate-200 rounded" />
                <div className="h-6 w-24 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section
        role="alert"
        className="bg-white border border-rose-200 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Analisis Belum Berhasil
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">{errorMessage}</p>
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={onDismissError}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Kembali
          </button>
        </div>
      </section>
    );
  }

  if (!record) {
    return (
      <section className="bg-white border border-[#EFE2DD] rounded-2xl p-10 text-center flex flex-col items-center justify-center min-h-[440px] shadow-lg shadow-slate-900/5">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF3EE] flex items-center justify-center text-[#D96B84] mb-4">
          <Receipt className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-[#111216]">
          Siap Menganalisis Pengeluaranmu
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 max-w-md leading-relaxed">
          Unggah foto struk atau ketik catatan belanja di panel kiri, lalu tekan Analisis Sekarang untuk melihat rincian kategori dan saran penghematan.
        </p>
        <button
          type="button"
          onClick={onLoadDemo}
          className="mt-5 px-4 py-2.5 text-sm font-semibold text-[#111216] bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-xl transition-colors"
        >
          Isi Contoh Catatan di Panel Kiri
        </button>
      </section>
    );
  }

  const formattedDate = new Date(record.createdAt).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <section
      aria-labelledby="result-title"
      className="bg-white border border-[#EFE2DD] rounded-2xl overflow-hidden shadow-xl shadow-slate-900/5"
    >
      <div className="bg-[#111216] text-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="result-title"
              className="text-lg sm:text-xl font-bold text-white text-balance"
            >
              {record.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              {record.merchantName && (
                <>
                  <span className="font-medium text-slate-200">{record.merchantName}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span>
                {record.sourceType === 'receipt_image'
                  ? 'Foto Struk'
                  : record.sourceType === 'combined'
                    ? 'Struk & Catatan'
                    : 'Catatan Harian'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F58549]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin Ringkasan</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex h-2 w-full rounded-full overflow-hidden bg-white/10">
            {breakdown
              .filter((row) => row.percentage > 0)
              .map((row) => {
                const barClass =
                  row.category === 'Jajan/Kopi'
                    ? 'bg-gradient-to-r from-[#D96B84] to-[#F58549]'
                    : row.category === 'Kebutuhan Pokok'
                      ? 'bg-[#7C4DFF]'
                      : row.category === 'Makanan & Minuman'
                        ? 'bg-emerald-400'
                        : row.category === 'Transportasi'
                          ? 'bg-sky-400'
                          : 'bg-slate-400';
                return (
                  <div
                    key={row.category}
                    title={`${row.category}: ${row.percentage}%`}
                    style={{ width: `${row.percentage}%` }}
                    className={`${barClass} transition-all duration-300`}
                  />
                );
              })}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300 font-mono-tabular">
            {breakdown
              .filter((row) => row.amount > 0)
              .map((row) => (
                <span key={row.category}>
                  {row.category}: {row.percentage}%
                </span>
              ))}
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        <p className="text-sm text-slate-700 leading-relaxed">
          {record.summaryMessage}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-100 py-4">
          <div>
            <p className="text-xs text-slate-500">Total Pengeluaran</p>
            <p className="mt-1 text-lg font-bold text-[#111216] font-mono-tabular">
              {formatRupiah(totals.totalExpense)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Bisa Dihemat (Impulsif)</p>
            <p className="mt-1 text-lg font-bold text-amber-700 font-mono-tabular">
              {formatRupiah(totals.impulsiveTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Potensi Hemat / Bulan</p>
            <p className="mt-1 text-lg font-bold text-[#7C4DFF] font-mono-tabular">
              {formatRupiah(totals.potentialMonthlySavings)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Item Terdeteksi</p>
            <p className="mt-1 text-lg font-bold text-[#111216] font-mono-tabular">
              {record.items.length}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({totals.impulsiveCount} impulsif)
              </span>
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#111216]">
              Rincian Item Belanja
            </h3>

            <button
              type="button"
              onClick={() => setOnlyImpulsive((prev) => !prev)}
              aria-pressed={onlyImpulsive}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                onlyImpulsive
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#FFF5F2] text-slate-700 hover:bg-[#FCECE7] border border-[#EFE2DD]'
              }`}
            >
              Impulsif Saja
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Filter kategori item"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#FFF6F3] border border-[#EFE2DD] rounded-xl"
          >
            {(['Semua', ...EXPENSE_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-white text-[#111216] shadow-2xs'
                    : 'text-slate-600 hover:text-[#111216]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-2.5">Item</th>
                  <th className="py-2.5 px-2">Kategori</th>
                  <th className="py-2.5 px-2 text-right">Qty</th>
                  <th className="py-2.5 px-2 text-right">Satuan</th>
                  <th className="py-2.5 px-2 text-right">Total</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-1.5 text-right">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 px-4 text-center text-sm text-slate-500">
                      Tidak ada item pada filter kategori ini.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FFF9F7] transition-colors">
                      <td className="py-2.5 px-2.5 align-top">
                        <div className="font-medium text-[#111216]">{item.name}</div>
                        {item.isImpulsive && item.impulsiveReason && (
                          <div className="mt-0.5 text-xs text-amber-800 leading-snug">
                            {item.impulsiveReason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 align-top text-xs text-slate-600 whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-2.5 px-2 align-top text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-2 align-top text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                        {formatRupiah(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-2 align-top text-right font-mono-tabular font-semibold text-[#111216] whitespace-nowrap">
                        {formatRupiah(item.totalPrice)}
                      </td>
                      <td className="py-2.5 px-2 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onToggleImpulsive(record.id, item.id)}
                          aria-label={`Ubah status ${item.name} dari ${
                            item.isImpulsive ? 'Bisa Dihemat' : 'Wajib'
                          }`}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg transition-colors ${
                            item.isImpulsive
                              ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {item.isImpulsive ? (
                            <>
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              <span>Bisa Dihemat</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Wajib</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-1.5 align-top text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteItem(record.id, item.id)}
                          aria-label={`Hapus item '${item.name}'`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-[#F58549]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#111216]">
              Saran Penghematan Konkret (Estimasi Bulanan)
            </h3>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {record.tips.map((tip, index) => (
              <div
                key={tip.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
              >
                <div className="space-y-1 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">0{index + 1}.</span>
                    <span>{tip.targetCategory}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#111216]">{tip.title}</h4>
                  <p className="text-sm text-slate-600 leading-relaxed">{tip.description}</p>
                </div>

                <div className="sm:text-right shrink-0">
                  <span className="block text-xs text-slate-500">Estimasi Hemat</span>
                  <span className="text-sm font-bold text-[#7C4DFF] font-mono-tabular whitespace-nowrap">
                    {formatRupiah(tip.estimatedMonthlySavings)} / bln
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
