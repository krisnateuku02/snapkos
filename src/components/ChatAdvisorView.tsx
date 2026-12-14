import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Loader2,
  RotateCcw,
  Send,
  User,
} from 'lucide-react';
import type { ChatMessage, FinancialChatContext } from '../types/expense';
import { QUICK_CHAT_PROMPTS } from '../data/demoData';
import { formatRupiah } from '../utils/expenseMath';

interface ChatAdvisorViewProps {
  messages: ChatMessage[];
  financialContext: FinancialChatContext;
  isSending: boolean;
  errorMessage: string;
  onSendMessage: (text: string) => void;
  onResetChat: () => void;
  onDismissError: () => void;
}

function renderFormattedLine(line: string, lineKey: string) {
  const normalized = line.replace(/^\s*[-*]\s+/, '• ');
  const parts = normalized.split(/(\*\*[^*]+\*\*)/g);
  return (
    <React.Fragment key={lineKey}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={`${lineKey}-${idx}`} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={`${lineKey}-${idx}`}>{part}</React.Fragment>;
      })}
    </React.Fragment>
  );
}

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <React.Fragment key={i}>
      {renderFormattedLine(line, `line-${i}`)}
      {i < lines.length - 1 && <br />}
    </React.Fragment>
  ));
}

export function ChatAdvisorView({
  messages,
  financialContext,
  isSending,
  errorMessage,
  onSendMessage,
  onResetChat,
  onDismissError,
}: ChatAdvisorViewProps) {
  const [inputText, setInputText] = useState('');
  const [localError, setLocalError] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) {
      setLocalError('Ketik dulu dong pertanyaannya biar SnapKos bisa bantu jawab.');
      return;
    }
    setLocalError('');
    setInputText('');
    onSendMessage(trimmed);
  };

  const handleQuickPrompt = (prompt: string) => {
    if (isSending) return;
    setLocalError('');
    onSendMessage(prompt);
  };

  return (
    <section
      aria-labelledby="chat-heading"
      className="bg-white border border-[#EFE2DD] rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5 flex flex-col"
    >
      <div className="bg-[#111216] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#7C4DFF] to-[#F58549] inline-flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" aria-hidden="true" />
            </span>
            <h1 id="chat-heading" className="text-lg sm:text-xl font-bold">
              Tanya SnapKos — Bestie Ngatur Duit Kos
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-300">
            Partner curhat keuangan yang santai tapi jujur — baca langsung saldo, jajan boros, sampai tagihan prioritasku yang mepet deadline.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetChat}
          disabled={isSending || messages.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 disabled:opacity-40 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Chat</span>
        </button>
      </div>

      <div className="bg-[#FFF6F3] border-b border-[#EFE2DD] px-5 py-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-700 font-mono-tabular">
        <span>
          Saldo:{' '}
          <strong
            className={
              financialContext.isLowBalance ? 'text-amber-700' : 'text-[#111216]'
            }
          >
            {formatRupiah(financialContext.currentBalance)}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Uang Masuk:{' '}
          <strong className="text-emerald-700">
            {formatRupiah(financialContext.totalIncome)}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Pengeluaran:{' '}
          <strong className="text-[#111216]">
            {formatRupiah(financialContext.totalExpense)}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Tagihan Prioritas:{' '}
          <strong
            className={
              financialContext.upcomingPriorities.length > 0
                ? 'text-amber-700'
                : 'text-[#111216]'
            }
          >
            {financialContext.upcomingPriorities.length}
          </strong>
        </span>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="Riwayat percakapan konsultasi keuangan"
        className="p-5 sm:p-6 space-y-4 min-h-[340px] max-h-[460px] overflow-y-auto bg-white"
      >
        {messages.length === 0 ? (
          <div className="py-8 text-center max-w-lg mx-auto space-y-2">
            <p className="text-sm font-semibold text-[#111216]">
              Yo bestie! Aku SnapKos, partner ngatur duit kosmu.
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mau cek jatah makan harian, curhat soal godaan jajan kopi, atau ngamanin duit buat bayar kos? Pilih pertanyaan cepat di bawah atau langsung ketik aja di kolom chat!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                data-testid={isUser ? 'chat-message-user' : 'chat-message-model'}
                className={`flex items-start gap-3 ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <span className="w-7 h-7 rounded-lg bg-[#111216] text-white inline-flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </span>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#111216] text-white whitespace-pre-line'
                      : 'bg-[#FFF6F3] border border-[#EFE2DD] text-[#111216]'
                  }`}
                >
                  {isUser ? msg.text : renderFormattedText(msg.text)}
                </div>

                {isUser && (
                  <span className="w-7 h-7 rounded-lg bg-[#F5F0FF] text-[#7C4DFF] inline-flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </span>
                )}
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-lg bg-[#111216] text-white inline-flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="rounded-2xl px-4 py-3 bg-[#FFF6F3] border border-[#EFE2DD] text-sm text-slate-600 inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#7C4DFF]" aria-hidden="true" />
              <span>Bentar ya, lagi ngitungin strategi dompetmu...</span>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {(errorMessage || localError) && (
        <div
          role="alert"
          className="mx-5 mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage || localError}</span>
          </div>
          {errorMessage && (
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs font-semibold underline shrink-0"
            >
              Tutup
            </button>
          )}
        </div>
      )}

      <div className="border-t border-[#F1E4DF] bg-[#FFF9F7] p-4 sm:p-5 space-y-3">
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-600">
            Pertanyaan Cepat
          </span>
          <div className="flex flex-wrap gap-2">
            {QUICK_CHAT_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSending}
                onClick={() => handleQuickPrompt(prompt)}
                className="text-left px-3 py-1.5 text-xs font-medium text-[#111216] bg-white hover:bg-[#F5F0FF] hover:text-[#7C4DFF] border border-[#E5D7D2] rounded-xl transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
          <label htmlFor="chat-advisor-input" className="sr-only">
            Tulis pertanyaan keuanganmu
          </label>
          <input
            id="chat-advisor-input"
            type="text"
            maxLength={2000}
            value={inputText}
            disabled={isSending}
            onChange={(e) => {
              setInputText(e.target.value);
              if (localError) setLocalError('');
            }}
            placeholder="Curhat soal sisa saldo, jatah jajan, atau tagihan kos..."
            className="flex-1 rounded-xl border border-[#E5D7D2] bg-white px-4 py-2.5 text-sm text-[#111216] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF] disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={isSending}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] hover:opacity-95 disabled:opacity-60 rounded-xl transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Kirim</span>
          </button>
        </form>
      </div>
    </section>
  );
}
