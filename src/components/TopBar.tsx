import React from 'react';
import { Bell, LogOut, Plus, ReceiptText } from 'lucide-react';

export type ActiveTab =
  | 'analisis'
  | 'riwayat'
  | 'ringkasan'
  | 'prioritas'
  | 'konsultasi';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onNewAnalysis: () => void;
  historyCount: number;
  urgentPriorityCount: number;
  userDisplayName: string;
  userEmail: string;
  onSignOut: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onNewAnalysis,
  historyCount,
  urgentPriorityCount,
  userDisplayName,
  userEmail,
  onSignOut,
}: TopBarProps) {
  const shortName = userDisplayName.trim().split(/\s+/)[0] || userEmail.split('@')[0] || 'Akun';

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    mobileLabel?: string;
    count?: number;
    badgeCount?: number;
  }> = [
    { id: 'analisis', label: 'Analisis' },
    { id: 'riwayat', label: 'Riwayat', count: historyCount },
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'prioritas', label: 'Prioritas', badgeCount: urgentPriorityCount },
    { id: 'konsultasi', label: 'Konsultasi AI', mobileLabel: 'Tanya AI' },
  ];

  return (
    <header className="border-b border-[#F1E4DF] bg-[#FFF6F3]/95 backdrop-blur-sm">
      <div className="px-3 sm:px-8 h-14 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => onSelectTab('analisis')}
          className="inline-flex items-center gap-1.5 sm:gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] rounded-lg"
        >
          <span className="inline-flex w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#111216] text-white items-center justify-center shrink-0">
            <ReceiptText className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </span>
          <span className="text-sm sm:text-lg font-bold tracking-tight text-[#111216]">
            SnapKos
          </span>
        </button>

        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-5 lg:gap-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const isAi = item.id === 'konsultasi';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] ${
                  isActive
                    ? isAi
                      ? 'border-[#7C4DFF] text-[#7C4DFF]'
                      : 'border-[#111216] text-[#111216]'
                    : 'border-transparent text-slate-600 hover:text-[#111216]'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="text-xs text-slate-500">({item.count})</span>
                )}
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700"
                    title={`${item.badgeCount} tagihan mendekati deadline`}
                  >
                    <Bell className="w-3 h-3" aria-hidden="true" />
                    <span>{item.badgeCount}</span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-[#111216] bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-lg sm:rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sm:hidden">Baru</span>
            <span className="hidden sm:inline">Catat Baru</span>
          </button>

          <div
            title={userEmail}
            className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl bg-white border border-[#EFE2DD] text-xs font-medium text-slate-700 max-w-[140px] truncate"
          >
            {shortName}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Keluar dari akun"
            title="Keluar dari akun"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-2 text-xs font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-[#E5D7D2] rounded-lg sm:rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Keluar</span>
          </button>
        </div>
      </div>

      <nav
        aria-label="Navigasi utama ponsel"
        className="flex md:hidden items-center justify-between gap-1 px-2.5 border-t border-[#F1E4DF] overflow-x-auto"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const isAi = item.id === 'konsultasi';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-2 px-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1 ${
                isActive
                  ? isAi
                    ? 'border-[#7C4DFF] text-[#7C4DFF]'
                    : 'border-[#111216] text-[#111216]'
                  : 'border-transparent text-slate-600 hover:text-[#111216]'
              }`}
            >
              <span>{item.mobileLabel ?? item.label}</span>
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                <span className="text-[10px] font-bold text-amber-700">
                  ({item.badgeCount})
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
