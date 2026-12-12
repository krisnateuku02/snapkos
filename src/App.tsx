import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bus,
  Coffee,
  MessageCircle,
  Package,
  ShoppingBasket,
  Utensils,
} from 'lucide-react';
import { ActiveTab, TopBar } from './components/TopBar';
import { WalletBar } from './components/WalletBar';
import { AnalyzerInputPanel } from './components/AnalyzerInputPanel';
import { AnalysisResultPanel } from './components/AnalysisResultPanel';
import { HistoryView } from './components/HistoryView';
import { SummaryView } from './components/SummaryView';
import { ChatAdvisorView } from './components/ChatAdvisorView';
import {
  DEMO_INCOME_AMOUNT,
  INITIAL_SEED_INCOMES,
  INITIAL_SEED_RECORDS,
} from './data/demoData';
import type {
  AnalysisRecord,
  ChatMessage,
  IncomeEntry,
  SourceType,
} from './types/expense';
import {
  buildFinancialChatContext,
  buildMutationLedger,
  computeWalletStats,
  recalculateRecordTotals,
  SanitizedAiPayload,
} from './utils/expenseMath';

const STORAGE_KEY = 'snapkos_records_v1';
const INCOMES_STORAGE_KEY = 'snapkos_incomes_v1';
const CHAT_STORAGE_KEY = 'snapkos_chat_v1';

function loadInitialRecords(): AnalysisRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_RECORDS));
      return INITIAL_SEED_RECORDS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_SEED_RECORDS;
    return parsed.filter(
      (r): r is AnalysisRecord =>
        Boolean(r && typeof r === 'object' && typeof r.id === 'string' && Array.isArray(r.items))
    );
  } catch {
    return INITIAL_SEED_RECORDS;
  }
}

function loadInitialIncomes(): IncomeEntry[] {
  try {
    const raw = window.localStorage.getItem(INCOMES_STORAGE_KEY);
    if (raw === null) {
      window.localStorage.setItem(INCOMES_STORAGE_KEY, JSON.stringify(INITIAL_SEED_INCOMES));
      return INITIAL_SEED_INCOMES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_SEED_INCOMES;
    return parsed.filter(
      (inc): inc is IncomeEntry =>
        Boolean(
          inc &&
            typeof inc === 'object' &&
            typeof inc.id === 'string' &&
            typeof inc.amount === 'number'
        )
    );
  } catch {
    return INITIAL_SEED_INCOMES;
  }
}

function loadInitialChat(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is ChatMessage =>
        Boolean(
          m &&
            typeof m === 'object' &&
            typeof m.id === 'string' &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string'
        )
    );
  } catch {
    return [];
  }
}

function saveRecordsSafely(records: AnalysisRecord[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    try {
      const compact = records.map((rec) =>
        rec.imagePreviewUrl?.startsWith('data:')
          ? { ...rec, imagePreviewUrl: undefined }
          : rec
      );
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage restrictions
    }
  }
}

export default function App() {
  const [initialRecords] = useState<AnalysisRecord[]>(loadInitialRecords);
  const [records, setRecords] = useState<AnalysisRecord[]>(initialRecords);
  const [incomes, setIncomes] = useState<IncomeEntry[]>(loadInitialIncomes);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(loadInitialChat);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analisis');
  const [activeRecordId, setActiveRecordId] = useState<string | null>(
    () => initialRecords[0]?.id ?? null
  );

  const [noteText, setNoteText] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiErrorMessage, setApiErrorMessage] = useState('');

  const [isChatSending, setIsChatSending] = useState(false);
  const [chatErrorMessage, setChatErrorMessage] = useState('');

  useEffect(() => {
    saveRecordsSafely(records);
  }, [records]);

  useEffect(() => {
    try {
      window.localStorage.setItem(INCOMES_STORAGE_KEY, JSON.stringify(incomes));
    } catch {
      // Ignore storage quota errors
    }
  }, [incomes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatMessages));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMessages]);

  const activeRecord = useMemo(
    () => records.find((r) => r.id === activeRecordId) ?? null,
    [records, activeRecordId]
  );

  const walletStats = useMemo(
    () => computeWalletStats(incomes, records),
    [incomes, records]
  );

  const mutationLedger = useMemo(
    () => buildMutationLedger(incomes, records),
    [incomes, records]
  );

  const financialChatContext = useMemo(
    () => buildFinancialChatContext(incomes, records),
    [incomes, records]
  );

  const handleAddIncome = (amount: number, description: string) => {
    const newIncome: IncomeEntry = {
      id: `inc-${Date.now()}`,
      description,
      amount,
      createdAt: new Date().toISOString(),
    };
    setIncomes((prev) => [newIncome, ...prev]);
  };

  const handleAddDemoIncome = () => {
    handleAddIncome(DEMO_INCOME_AMOUNT, 'Kiriman Bulanan Kos (Demo)');
  };

  const handleDeleteIncome = (incomeId: string) => {
    setIncomes((prev) => prev.filter((inc) => inc.id !== incomeId));
  };

  const handleNewAnalysis = () => {
    setActiveTab('analisis');
    setActiveRecordId(null);
    setNoteText('');
    setImagePreviewUrl('');
    setValidationError('');
    setApiErrorMessage('');
  };

  const handleLoadDemo = () => {
    const demo = INITIAL_SEED_RECORDS[0];
    setRecords((prev) => {
      const exists = prev.some((r) => r.id === demo.id);
      return exists ? prev : [demo, ...prev];
    });
    setActiveRecordId(demo.id);
    setActiveTab('analisis');
    setApiErrorMessage('');
  };

  const handleSubmitAnalyze = async () => {
    const trimmedNote = noteText.trim();
    const hasImage = imagePreviewUrl.trim().length > 0;

    if (!trimmedNote && !hasImage) {
      setValidationError('Masukkan foto struk atau tulis catatan pengeluaran dulu, ya.');
      return;
    }

    setValidationError('');
    setApiErrorMessage('');
    setIsAnalyzing(true);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteText: trimmedNote || undefined,
          imageDataUrl: hasImage ? imagePreviewUrl : undefined,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          typeof data?.error === 'string' && data.error.trim().length > 0
            ? data.error
            : 'Gagal menganalisis pengeluaran. Coba periksa input dan ulangi lagi.';
        setApiErrorMessage(message);
        setIsAnalyzing(false);
        return;
      }

      const payload = data as SanitizedAiPayload;
      const sourceType: SourceType =
        hasImage && trimmedNote
          ? 'combined'
          : hasImage
            ? 'receipt_image'
            : 'text_note';

      const newRecord: AnalysisRecord = {
        id: `rec-${Date.now()}`,
        title: payload.title,
        createdAt: new Date().toISOString(),
        sourceType,
        merchantName: payload.merchantName,
        noteText: trimmedNote || undefined,
        imagePreviewUrl: hasImage ? imagePreviewUrl : undefined,
        summaryMessage: payload.summaryMessage,
        items: payload.items,
        tips: payload.tips,
        totalExpense: payload.totalExpense,
        impulsiveTotal: payload.impulsiveTotal,
        potentialMonthlySavings: payload.potentialMonthlySavings,
      };

      setRecords((prev) => [newRecord, ...prev]);
      setActiveRecordId(newRecord.id);
      setNoteText('');
      setImagePreviewUrl('');
    } catch {
      setApiErrorMessage(
        'Tidak dapat terhubung ke server analisis. Pastikan koneksi aktif dan coba lagi.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendChatMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `chat-u-${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };

    const priorHistory = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, userMsg]);
    setChatErrorMessage('');
    setIsChatSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          financialContext: financialChatContext,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errText =
          typeof data?.error === 'string' && data.error.trim().length > 0
            ? data.error
            : 'Gagal menghubungi asisten SnapKos. Coba ulangi lagi.';
        setChatErrorMessage(errText);
        setIsChatSending(false);
        return;
      }

      const botMsg: ChatMessage = {
        id: `chat-m-${Date.now()}`,
        role: 'model',
        text: typeof data?.reply === 'string' ? data.reply : 'Maaf, belum ada balasan.',
        createdAt: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, botMsg]);
    } catch {
      setChatErrorMessage(
        'Tidak dapat terhubung ke server Konsultasi AI. Pastikan koneksi aktif.'
      );
    } finally {
      setIsChatSending(false);
    }
  };

  const handleToggleImpulsive = (recordId: string, itemId: string) => {
    setRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const updatedItems = rec.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                isImpulsive: !item.isImpulsive,
                impulsiveReason: !item.isImpulsive
                  ? item.impulsiveReason ?? 'Ditandai manual sebagai pengeluaran yang bisa dihemat.'
                  : undefined,
              }
            : item
        );
        const totals = recalculateRecordTotals(updatedItems, rec.tips);
        return {
          ...rec,
          items: updatedItems,
          totalExpense: totals.totalExpense,
          impulsiveTotal: totals.impulsiveTotal,
          potentialMonthlySavings: totals.potentialMonthlySavings,
        };
      })
    );
  };

  const handleDeleteItem = (recordId: string, itemId: string) => {
    setRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const updatedItems = rec.items.filter((item) => item.id !== itemId);
        const totals = recalculateRecordTotals(updatedItems, rec.tips);
        return {
          ...rec,
          items: updatedItems,
          totalExpense: totals.totalExpense,
          impulsiveTotal: totals.impulsiveTotal,
          potentialMonthlySavings: totals.potentialMonthlySavings,
        };
      })
    );
  };

  const handleDeleteRecord = (recordId: string) => {
    setRecords((prev) => {
      const remaining = prev.filter((r) => r.id !== recordId);
      if (activeRecordId === recordId) {
        setActiveRecordId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleSelectRecord = (recordId: string) => {
    setActiveRecordId(recordId);
    setActiveTab('analisis');
    setApiErrorMessage('');
  };

  const handleOpenMutations = () => {
    setActiveTab('ringkasan');
    setTimeout(() => {
      document.getElementById('mutation-ledger-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 50);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-[#7B4AE2] via-[#C86D8D] to-[#F38654] p-2.5 sm:p-5 lg:p-7">
      <div className="max-w-[1320px] mx-auto rounded-[22px] sm:rounded-[28px] bg-[#FFF6F3] shadow-2xl shadow-purple-950/20 overflow-hidden flex flex-col min-h-[calc(100vh-3.5rem)]">
        <TopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onNewAnalysis={handleNewAnalysis}
          historyCount={records.length}
        />

        <main className="flex-1 min-w-0 px-3.5 sm:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
          {(activeTab === 'analisis' || activeTab === 'ringkasan') && (
            <WalletBar
              wallet={walletStats}
              mutationCount={mutationLedger.length}
              onAddIncome={handleAddIncome}
              onAddDemoIncome={handleAddDemoIncome}
              onOpenMutations={activeTab === 'analisis' ? handleOpenMutations : undefined}
            />
          )}

          {activeTab === 'analisis' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start min-w-0">
              <div className="lg:col-span-5 min-w-0">
                <AnalyzerInputPanel
                  noteText={noteText}
                  imagePreviewUrl={imagePreviewUrl}
                  isAnalyzing={isAnalyzing}
                  validationError={validationError}
                  onChangeNoteText={setNoteText}
                  onChangeImage={setImagePreviewUrl}
                  onSetValidationError={setValidationError}
                  onSubmitAnalyze={handleSubmitAnalyze}
                  onClearValidation={() => setValidationError('')}
                />
              </div>
              <div className="lg:col-span-7 min-w-0">
                <AnalysisResultPanel
                  record={activeRecord}
                  isAnalyzing={isAnalyzing}
                  errorMessage={apiErrorMessage}
                  onDismissError={() => setApiErrorMessage('')}
                  onToggleImpulsive={handleToggleImpulsive}
                  onDeleteItem={handleDeleteItem}
                  onLoadDemo={handleLoadDemo}
                />
              </div>
            </div>
          )}

          {activeTab === 'riwayat' && (
            <HistoryView
              records={records}
              activeRecordId={activeRecordId}
              onSelectRecord={handleSelectRecord}
              onDeleteRecord={handleDeleteRecord}
              onStartNew={handleNewAnalysis}
            />
          )}

          {activeTab === 'ringkasan' && (
            <SummaryView
              records={records}
              mutations={mutationLedger}
              onStartNew={handleNewAnalysis}
              onSelectRecord={handleSelectRecord}
              onDeleteIncome={handleDeleteIncome}
            />
          )}

          {activeTab === 'konsultasi' && (
            <ChatAdvisorView
              messages={chatMessages}
              financialContext={financialChatContext}
              isSending={isChatSending}
              errorMessage={chatErrorMessage}
              onSendMessage={handleSendChatMessage}
              onResetChat={() => {
                setChatMessages([]);
                setChatErrorMessage('');
              }}
              onDismissError={() => setChatErrorMessage('')}
            />
          )}
        </main>

        <footer className="bg-white border-t border-[#F1E4DF] px-4 sm:px-8 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-slate-700 text-center">
            <span>
              <strong className="font-semibold text-[#111216]">5 kategori pengeluaran otomatis</strong>{' '}
              — ekstrak item, pantau saldo dompet, dan konsultasi keuangan AI
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('konsultasi')}
              className="inline-flex items-center gap-1 font-semibold text-[#D96B84] hover:text-[#7C4DFF] transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tanya SnapKos sekarang</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs sm:text-sm font-semibold text-[#111216]">
            <span className="inline-flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#111216]" aria-hidden="true" />
              <span>Makanan &amp; Minuman</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <ShoppingBasket className="w-4 h-4 text-[#111216]" aria-hidden="true" />
              <span>Kebutuhan Pokok</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Coffee className="w-4 h-4 text-[#111216]" aria-hidden="true" />
              <span>Jajan/Kopi</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Bus className="w-4 h-4 text-[#111216]" aria-hidden="true" />
              <span>Transportasi</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Package className="w-4 h-4 text-[#111216]" aria-hidden="true" />
              <span>Lainnya</span>
            </span>
          </div>
        </footer>
      </div>

      {activeTab !== 'konsultasi' && (
        <button
          type="button"
          onClick={() => setActiveTab('konsultasi')}
          aria-label="Buka Konsultasi AI Tanya SnapKos"
          className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-30 inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-2 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-[#111216] hover:bg-slate-800 rounded-full shadow-xl shadow-slate-900/25 border border-white/15 transition-transform hover:scale-[1.02] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
        >
          <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F58549]" aria-hidden="true" />
          <span>Tanya SnapKos</span>
        </button>
      )}
    </div>
  );
}
