import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { AnalysisRecord, SourceType } from '../types/expense';
import { formatRupiah } from '../utils/expenseMath';

interface HistoryViewProps {
  records: AnalysisRecord[];
  activeRecordId: string | null;
  onSelectRecord: (recordId: string) => void;
  onDeleteRecord: (recordId: string) => void;
  onStartNew: () => void;
}

export function HistoryView({
  records,
  activeRecordId,
  onSelectRecord,
  onDeleteRecord,
  onStartNew,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | SourceType>('all');

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (sourceFilter !== 'all' && rec.sourceType !== sourceFilter) {
        return false;
      }
      if (!q) return true;
      const matchTitle = rec.title.toLowerCase().includes(q);
      const matchMerchant = (rec.merchantName ?? '').toLowerCase().includes(q);
      const matchItem = rec.items.some((i) => i.name.toLowerCase().includes(q));
      return matchTitle || matchMerchant || matchItem;
    });
  }, [records, searchQuery, sourceFilter]);

  return (
    <section
      aria-labelledby="history-heading"
      className="bg-white border border-[#EFE2DD] rounded-2xl p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 id="history-heading" className="text-xl font-bold text-[#111216]">
            Riwayat Analisis Pengeluaran
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Semua struk dan catatan harianmu tersimpan aman dan terpisah di akun Google-mu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <label htmlFor="history-search" className="sr-only">
              Cari riwayat pengeluaran
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari toko atau item..."
              className="pl-9 pr-3 py-2 text-sm border border-[#E5D7D2] rounded-xl bg-white text-[#111216] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#FFF6F3] border border-[#EFE2DD] rounded-xl">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'receipt_image', label: 'Foto Struk' },
                { id: 'text_note', label: 'Catatan' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === opt.id
                    ? 'bg-white text-[#111216] shadow-2xs'
                    : 'text-slate-600 hover:text-[#111216]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <div className="border-t border-slate-100 py-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            {records.length === 0
              ? 'Belum ada riwayat analisis yang tersimpan.'
              : 'Tidak ada riwayat yang cocok dengan pencarianmu.'}
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] rounded-xl transition-opacity hover:opacity-95"
          >
            Mulai Analisis Baru
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {filteredRecords.map((rec) => {
            const dateStr = new Date(rec.createdAt).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
            const isSelected = rec.id === activeRecordId;

            return (
              <div
                key={rec.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-[#111216]">
                      {rec.title}
                    </h2>
                    {isSelected && (
                      <span className="text-xs font-medium text-[#7C4DFF]">
                        · Sedang dibuka
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{dateStr}</span>
                    {rec.merchantName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{rec.merchantName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{rec.items.length} item</span>
                    <span aria-hidden="true">·</span>
                    <span>Impulsif: {formatRupiah(rec.impulsiveTotal)}</span>
                  </div>
                  <p className="text-sm text-slate-600 line-clamp-1">
                    {rec.summaryMessage}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="sm:text-right">
                    <span className="block text-xs text-slate-500">Total</span>
                    <span className="text-sm font-bold text-[#111216] font-mono-tabular">
                      {formatRupiah(rec.totalExpense)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#111216] bg-[#FFF6F3] hover:bg-[#FCECE7] border border-[#EFE2DD] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>Buka</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Hapus riwayat '${rec.title}'`}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
