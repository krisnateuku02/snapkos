import React, { useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react';
import type { AnalysisRecord, MutationEntry } from '../types/expense';
import { aggregateHistorySummary, formatRupiah } from '../utils/expenseMath';

interface SummaryViewProps {
  records: AnalysisRecord[];
  mutations: MutationEntry[];
  onStartNew: () => void;
  onSelectRecord: (recordId: string) => void;
  onDeleteIncome: (incomeId: string) => void;
}

export function SummaryView({
  records,
  mutations,
  onStartNew,
  onSelectRecord,
  onDeleteIncome,
}: SummaryViewProps) {
  const summary = useMemo(() => aggregateHistorySummary(records), [records]);

  const topImpulsiveItems = useMemo(() => {
    return records
      .flatMap((r) => r.items)
      .filter((item) => item.isImpulsive)
      .sort((a, b) => b.totalPrice - a.totalPrice)
      .slice(0, 6);
  }, [records]);

  return (
    <div className="space-y-6">
      <section
        id="mutation-ledger-section"
        aria-labelledby="mutations-heading"
        className="bg-white border border-[#EFE2DD] rounded-2xl p-6 shadow-sm space-y-4"
      >
        <div>
          <h2 id="mutations-heading" className="text-lg font-bold text-[#111216]">
            Rekap Mutasi (Uang Masuk &amp; Pengeluaran)
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
            Setiap uang masuk menambah saldo, dan setiap analisis struk atau catatan otomatis memotong saldo dompetmu.
          </p>
        </div>

        {mutations.length === 0 ? (
          <p className="text-sm text-slate-600 py-4">
            Belum ada mutasi uang masuk atau pengeluaran tercatat.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Keterangan</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3 text-right">Mutasi</th>
                  <th className="py-2.5 px-2 text-right">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {mutations.map((mut) => {
                  const dateStr = new Date(mut.createdAt).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  });
                  const isIncome = mut.type === 'income';
                  return (
                    <tr key={mut.id} className="hover:bg-[#FFF9F7] transition-colors">
                      <td className="py-2.5 px-3 text-xs text-slate-500 whitespace-nowrap font-mono-tabular">
                        {dateStr}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#111216]">
                        <div className="inline-flex items-center gap-2">
                          {isIncome ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#D96B84] shrink-0" aria-hidden="true" />
                          )}
                          <span>{mut.title}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {mut.categoryLabel}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                          isIncome ? 'text-emerald-700' : 'text-[#111216]'
                        }`}
                      >
                        {isIncome ? `+${formatRupiah(mut.amount)}` : `-${formatRupiah(mut.amount)}`}
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap">
                        {isIncome ? (
                          <button
                            type="button"
                            onClick={() => onDeleteIncome(mut.id)}
                            aria-label={`Hapus pemasukan '${mut.title}'`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          mut.sourceRecordId && (
                            <button
                              type="button"
                              onClick={() => onSelectRecord(mut.sourceRecordId!)}
                              className="text-xs font-medium text-[#7C4DFF] hover:underline px-1.5 py-1"
                            >
                              Detail
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {records.length === 0 ? (
        <section className="bg-white border border-[#EFE2DD] rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <h1 className="text-lg font-bold text-[#111216]">Ringkasan Pola Pengeluaran</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Belum ada data pengeluaran untuk dirangkum. Analisis struk atau catatan pertamamu terlebih dahulu.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] rounded-xl transition-opacity hover:opacity-95"
          >
            Analisis Pengeluaran
          </button>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="summary-heading"
            className="bg-white border border-[#EFE2DD] rounded-2xl p-6 shadow-sm space-y-6"
          >
            <div>
              <h1 id="summary-heading" className="text-xl font-bold text-[#111216]">
                Ringkasan Pola Pengeluaran
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Akumulasi dari {summary.recordCount} catatan &amp; struk ({summary.itemCount} item belanja).
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-slate-100 py-4">
              <div>
                <p className="text-xs text-slate-500">Total Pengeluaran Tercatat</p>
                <p className="mt-1 text-xl font-bold text-[#111216] font-mono-tabular">
                  {formatRupiah(summary.totalSpent)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Jajan / Impulsif</p>
                <p className="mt-1 text-xl font-bold text-amber-700 font-mono-tabular">
                  {formatRupiah(summary.totalImpulsive)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Porsi Impulsif</p>
                <p className="mt-1 text-xl font-bold text-[#111216] font-mono-tabular">
                  {summary.impulsiveRatio}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Akumulasi Potensi Hemat / Bln</p>
                <p className="mt-1 text-xl font-bold text-[#7C4DFF] font-mono-tabular">
                  {formatRupiah(summary.totalTipsPotential)}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-[#111216]">
                Distribusi per Kategori
              </h2>
              <div className="space-y-3.5">
                {summary.breakdown.map((row) => (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-800">{row.category}</span>
                        <span className="text-xs text-slate-500">· {row.count} item</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-tabular">
                        <span className="text-xs text-slate-500">{row.percentage}%</span>
                        <span className="font-semibold text-[#111216]">
                          {formatRupiah(row.amount)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-[#FFF5F2] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          row.category === 'Jajan/Kopi'
                            ? 'bg-gradient-to-r from-[#D96B84] to-[#F58549]'
                            : 'bg-[#7C4DFF]'
                        }`}
                        style={{ width: `${row.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section
            aria-labelledby="top-impulsive-heading"
            className="bg-white border border-[#EFE2DD] rounded-2xl p-6 shadow-sm space-y-4"
          >
            <div>
              <h2 id="top-impulsive-heading" className="text-base font-semibold text-[#111216]">
                Daftar Item Bisa Dihemat Terbesar
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Item yang paling sering menguras bujet harian dan layak dicarikan alternatifnya.
              </p>
            </div>

            {topImpulsiveItems.length === 0 ? (
              <p className="text-sm text-slate-600 py-4">
                Mantap! Belum ada pengeluaran impulsif yang tercatat.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3">Kategori</th>
                      <th className="py-2.5 px-3">Alasan Hemat</th>
                      <th className="py-2.5 px-3 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {topImpulsiveItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3 font-medium text-[#111216]">{item.name}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">
                          {item.impulsiveReason ?? 'Pengeluaran opsional yang dapat dikurangi.'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-amber-700 whitespace-nowrap">
                          {formatRupiah(item.totalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
