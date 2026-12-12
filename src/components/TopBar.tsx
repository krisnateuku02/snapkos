import React from 'react';
import { Plus, ReceiptText } from 'lucide-react';

export type ActiveTab = 'analisis' | 'riwayat' | 'ringkasan' | 'konsultasi';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onNewAnalysis: () => void;
  historyCount: number;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onNewAnalysis,
  historyCount,
}: TopBarProps) {
  return (
    <header className="border-b border-[#F1E4DF] bg-[#FFF6F3]/95 backdrop-blur-sm">
      <div className="px-2.5 sm:px-8 h-14 sm:h-[72px] flex items-center justify-between gap-1 sm:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('analisis')}
          className="inline-flex items-center gap-1 sm:gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] rounded-lg"
        >
          <span className="inline-flex w-5 h-5 sm:w-8 sm:h-8 rounded-md sm:rounded-xl bg-[#111216] text-white items-center justify-center shrink-0">
            <ReceiptText className="w-3 h-3 sm:w-4 sm:h-4" aria-hidden="true" />
          </span>
          <span className="text-xs sm:text-lg font-bold tracking-tight text-[#111216]">
            SnapKos
          </span>
        </button>

        <nav aria-label="Navigasi utama" className="flex items-center gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => onSelectTab('analisis')}
            aria-current={activeTab === 'analisis' ? 'page' : undefined}
            className={`py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] ${
              activeTab === 'analisis'
                ? 'border-[#111216] text-[#111216]'
                : 'border-transparent text-slate-600 hover:text-[#111216]'
            }`}
          >
            Analisis
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('riwayat')}
            aria-current={activeTab === 'riwayat' ? 'page' : undefined}
            className={`py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] ${
              activeTab === 'riwayat'
                ? 'border-[#111216] text-[#111216]'
                : 'border-transparent text-slate-600 hover:text-[#111216]'
            }`}
          >
            Riwayat<span className="hidden sm:inline"> ({historyCount})</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('ringkasan')}
            aria-current={activeTab === 'ringkasan' ? 'page' : undefined}
            className={`py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] ${
              activeTab === 'ringkasan'
                ? 'border-[#111216] text-[#111216]'
                : 'border-transparent text-slate-600 hover:text-[#111216]'
            }`}
          >
            Ringkasan
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('konsultasi')}
            aria-current={activeTab === 'konsultasi' ? 'page' : undefined}
            className={`py-2 text-[11px] sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] ${
              activeTab === 'konsultasi'
                ? 'border-[#7C4DFF] text-[#7C4DFF]'
                : 'border-transparent text-slate-600 hover:text-[#111216]'
            }`}
          >
            <span className="sm:hidden">Tanya AI</span>
            <span className="hidden sm:inline">Konsultasi AI</span>
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-0.5 sm:gap-1.5 px-2 sm:px-4 py-1 sm:py-2 text-[11px] sm:text-sm font-medium text-[#111216] bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-lg sm:rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
          >
            <Plus className="w-3 h-3 sm:w-4 sm:h-4" aria-hidden="true" />
            <span className="sm:hidden">Baru</span>
            <span className="hidden sm:inline">Catat Baru</span>
          </button>
        </div>
      </div>
    </header>
  );
}
