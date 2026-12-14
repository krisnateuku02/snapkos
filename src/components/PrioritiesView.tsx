import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type PriorityExpense,
} from '../types/expense';
import {
  addDaysToDateString,
  formatRupiah,
  getLocalDateString,
  getPriorityDeadlineInfo,
  sortPriorityExpenses,
} from '../utils/expenseMath';
import {
  buildGoogleCalendarTemplateUrl,
  generatePriorityIcsContent,
} from '../utils/googleCalendar';
import { isSafeHttpsUrl } from '../utils/securityHelpers';

export interface PriorityFormValues {
  title: string;
  amount: number;
  dueDate: string;
  reminderDaysBefore: number;
  category: ExpenseCategory;
  notes?: string;
}

interface PrioritiesViewProps {
  priorities: PriorityExpense[];
  hasCalendarToken: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  syncingPriorityId: string | null;
  statusMessage: string;
  errorMessage: string;
  onDismissMessages: () => void;
  onConnectCalendar: () => Promise<void>;
  onRequestBrowserNotifications: () => Promise<void>;
  onCreatePriority: (values: PriorityFormValues) => Promise<void>;
  onUpdatePriority: (priorityId: string, values: PriorityFormValues) => Promise<void>;
  onTogglePaid: (priority: PriorityExpense) => Promise<void>;
  onDeletePriority: (priorityId: string) => Promise<void>;
  onRecordAsExpense: (priority: PriorityExpense) => Promise<void>;
  onSyncToCalendar: (priority: PriorityExpense) => Promise<void>;
  onUpdateCalendarEvent: (priority: PriorityExpense) => Promise<void>;
  onDeleteCalendarEvent: (priority: PriorityExpense) => Promise<void>;
}

const PRIORITY_PRESETS: Array<{ title: string; category: ExpenseCategory }> = [
  { title: 'Sewa Kos Bulanan', category: 'Kebutuhan Pokok' },
  { title: 'Token Listrik Kos', category: 'Kebutuhan Pokok' },
  { title: 'Tagihan WiFi', category: 'Lainnya' },
  { title: 'Laundry Bulanan', category: 'Kebutuhan Pokok' },
];

export function PrioritiesView({
  priorities,
  hasCalendarToken,
  notificationPermission,
  syncingPriorityId,
  statusMessage,
  errorMessage,
  onDismissMessages,
  onConnectCalendar,
  onRequestBrowserNotifications,
  onCreatePriority,
  onUpdatePriority,
  onTogglePaid,
  onDeletePriority,
  onRecordAsExpense,
  onSyncToCalendar,
  onUpdateCalendarEvent,
  onDeleteCalendarEvent,
}: PrioritiesViewProps) {
  const todayStr = getLocalDateString();
  const defaultDueDate = addDaysToDateString(todayStr, 3);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dueDateInput, setDueDateInput] = useState(defaultDueDate);
  const [reminderDaysInput, setReminderDaysInput] = useState('3');
  const [categoryInput, setCategoryInput] = useState<ExpenseCategory>('Kebutuhan Pokok');
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Explicit user confirmation modal before modifying or deleting existing Google Calendar events
  const [confirmCalendarAction, setConfirmCalendarAction] = useState<{
    mode: 'update' | 'delete';
    priority: PriorityExpense;
  } | null>(null);

  const sortedPriorities = useMemo(
    () => sortPriorityExpenses(priorities, todayStr),
    [priorities, todayStr]
  );

  const summaryStats = useMemo(() => {
    let unpaidTotal = 0;
    let unpaidCount = 0;
    let urgentCount = 0;

    for (const p of priorities) {
      if (!p.isPaid) {
        unpaidTotal += p.amount;
        unpaidCount += 1;
        const info = getPriorityDeadlineInfo(p.dueDate, p.reminderDaysBefore, false, todayStr);
        if (info.shouldNotify) {
          urgentCount += 1;
        }
      }
    }

    return { unpaidTotal, unpaidCount, urgentCount };
  }, [priorities, todayStr]);

  const resetForm = () => {
    setEditingId(null);
    setTitleInput('');
    setAmountInput('');
    setDueDateInput(defaultDueDate);
    setReminderDaysInput('3');
    setCategoryInput('Kebutuhan Pokok');
    setNotesInput('');
    setFormError('');
  };

  const openNewForm = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const openEditForm = (priority: PriorityExpense) => {
    setEditingId(priority.id);
    setTitleInput(priority.title);
    setAmountInput(String(priority.amount));
    setDueDateInput(priority.dueDate);
    setReminderDaysInput(String(priority.reminderDaysBefore));
    setCategoryInput(priority.category);
    setNotesInput(priority.notes ?? '');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = titleInput.trim();
    const numericAmount = Number(amountInput.replace(/[^\d]/g, ''));
    const reminderDays = Number(reminderDaysInput);
    const trimmedNotes = notesInput.trim();

    if (!trimmedTitle || trimmedTitle.length > 120) {
      setFormError('Isi nama tagihan prioritas (1–120 karakter).');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 1000000000) {
      setFormError('Masukkan nominal perkiraan tagihan yang valid (> Rp 0).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDateInput)) {
      setFormError('Pilih tanggal jatuh tempo yang valid.');
      return;
    }
    if (!Number.isInteger(reminderDays) || reminderDays < 0 || reminderDays > 30) {
      setFormError('Pengingat harus antara 0 sampai 30 hari sebelum jatuh tempo.');
      return;
    }
    if (trimmedNotes.length > 300) {
      setFormError('Catatan maksimal 300 karakter.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    try {
      const payload: PriorityFormValues = {
        title: trimmedTitle,
        amount: Math.round(numericAmount),
        dueDate: dueDateInput,
        reminderDaysBefore: reminderDays,
        category: categoryInput,
        notes: trimmedNotes || undefined,
      };
      if (editingId) {
        await onUpdatePriority(editingId, payload);
      } else {
        await onCreatePriority(payload);
      }
      resetForm();
      setIsFormOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadIcs = (priority: PriorityExpense) => {
    const content = generatePriorityIcsContent(priority);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeSlug = priority.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'tagihan';
    link.download = `snapkos-${safeSlug}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="priorities-heading"
        className="bg-white border border-[#EFE2DD] rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5"
      >
        <div className="bg-[#111216] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7C4DFF] to-[#F58549] inline-flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-4 h-4 text-white" aria-hidden="true" />
              </span>
              <h1 id="priorities-heading" className="text-lg sm:text-xl font-bold">
                Pengeluaran Prioritas &amp; Pengingat Deadline
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Kunci kewajiban penting seperti bayar kos, listrik, atau WiFi biar uangnya nggak kepakai jajan, lengkap dengan notifikasi &amp; sinkronisasi Google Calendar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (isFormOpen && !editingId ? setIsFormOpen(false) : openNewForm())}
              data-testid="add-priority-button"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] hover:opacity-95 rounded-xl transition-opacity whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Prioritas</span>
            </button>
          </div>
        </div>

        <div className="bg-[#FFF6F3] border-b border-[#EFE2DD] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-700 font-mono-tabular">
            <span>
              Belum Lunas:{' '}
              <strong className="text-[#111216]">
                {formatRupiah(summaryStats.unpaidTotal)}
              </strong>{' '}
              ({summaryStats.unpaidCount} tagihan)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Mendekati / Lewat Deadline:{' '}
              <strong
                className={
                  summaryStats.urgentCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                }
              >
                {summaryStats.urgentCount}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void onRequestBrowserNotifications()}
                disabled={notificationPermission === 'granted'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  notificationPermission === 'granted'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                    : 'bg-white hover:bg-slate-50 border-[#E5D7D2] text-[#111216]'
                }`}
              >
                {notificationPermission === 'granted' ? (
                  <>
                    <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Notifikasi Browser Aktif</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5 text-[#7C4DFF]" aria-hidden="true" />
                    <span>Aktifkan Notifikasi Browser</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void onConnectCalendar()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                hasCalendarToken
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-white hover:bg-[#F5F0FF] border-[#E5D7D2] text-[#7C4DFF]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {hasCalendarToken
                  ? 'Google Calendar Tersambung'
                  : 'Hubungkan Google Calendar'}
              </span>
            </button>
          </div>
        </div>

        {(statusMessage || errorMessage) && (
          <div className="px-5 pt-4">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-900"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={onDismissMessages}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}
            {statusMessage && !errorMessage && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={onDismissMessages}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>
        )}

        {isFormOpen && (
          <form
            noValidate
            onSubmit={(e) => void handleSubmit(e)}
            className="p-5 sm:p-6 bg-[#FFF9F7] border-b border-[#EFE2DD] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111216]">
                {editingId ? 'Edit Pengeluaran Prioritas' : 'Tambah Pengeluaran Prioritas Baru'}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500 hidden sm:inline">Preset cepat:</span>
                {PRIORITY_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => {
                      setTitleInput(preset.title);
                      setCategoryInput(preset.category);
                    }}
                    className="px-2 py-1 rounded-lg bg-white hover:bg-[#F5F0FF] border border-[#E5D7D2] text-slate-700 font-medium transition-colors"
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label htmlFor="prio-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Tagihan / Prioritas
                </label>
                <input
                  id="prio-title"
                  type="text"
                  maxLength={120}
                  value={titleInput}
                  onChange={(e) => {
                    setTitleInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Misal: Sewa Kos Bulan Ini"
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="prio-amount" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  id="prio-amount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="950000"
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prio-due" className="block text-xs font-semibold text-slate-700 mb-1">
                  Jatuh Tempo
                </label>
                <input
                  id="prio-due"
                  type="date"
                  value={dueDateInput}
                  onChange={(e) => {
                    setDueDateInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-2.5 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prio-reminder" className="block text-xs font-semibold text-slate-700 mb-1">
                  Ingatkan (H-)
                </label>
                <select
                  id="prio-reminder"
                  value={reminderDaysInput}
                  onChange={(e) => setReminderDaysInput(e.target.value)}
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-2.5 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                >
                  {[0, 1, 2, 3, 5, 7, 14].map((d) => (
                    <option key={d} value={d}>
                      {d === 0 ? 'Hari H' : `H-${d} hari`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label htmlFor="prio-category" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori
                </label>
                <select
                  id="prio-category"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value as ExpenseCategory)}
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="prio-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Opsional
                </label>
                <input
                  id="prio-notes"
                  type="text"
                  maxLength={300}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Misal: Transfer ke BCA ibu kos"
                  className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3 py-2 text-sm text-[#111216] focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF]"
                />
              </div>

              <div className="sm:col-span-3 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 text-sm font-semibold text-white bg-[#111216] hover:bg-slate-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                >
                  {isSubmitting ? 'Menyimpan...' : editingId ? 'Simpan Revisi' : 'Simpan Tagihan'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setIsFormOpen(false);
                  }}
                  className="px-3 py-2 text-sm font-medium text-slate-600 bg-white border border-[#E5D7D2] hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  Batal
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </p>
            )}
          </form>
        )}

        <div className="p-5 sm:p-6">
          {sortedPriorities.length === 0 ? (
            <div className="py-10 text-center space-y-3 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-[#FFF3EE] text-[#D96B84] flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-[#111216]">
                Belum Ada Pengeluaran Prioritas
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Catat kewajiban rutin seperti bayar kos, listrik, internet, atau cicilan supaya kamu dapat pengingat sebelum tanggal jatuh tempo dan bisa langsung simpan ke Google Calendar.
              </p>
              <button
                type="button"
                onClick={openNewForm}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] rounded-xl transition-opacity hover:opacity-95"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Buat Tagihan Prioritas Pertama</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedPriorities.map((prio) => {
                const info = getPriorityDeadlineInfo(
                  prio.dueDate,
                  prio.reminderDaysBefore,
                  prio.isPaid,
                  todayStr
                );
                const isSyncing = syncingPriorityId === prio.id;
                const dueLabel = new Date(`${prio.dueDate}T00:00:00`).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });

                const statusClass =
                  info.status === 'paid'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : info.status === 'overdue'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : info.status === 'today' || info.status === 'urgent'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200';

                return (
                  <article
                    key={prio.id}
                    className={`py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
                      prio.isPaid ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold border rounded-md ${statusClass}`}
                        >
                          {info.status === 'paid' ? (
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ) : info.shouldNotify ? (
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{info.badgeLabel}</span>
                        </span>

                        <h2
                          className={`text-base font-semibold text-[#111216] ${
                            prio.isPaid ? 'line-through text-slate-500' : ''
                          }`}
                        >
                          {prio.title}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span>Jatuh tempo: {dueLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{prio.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Pengingat:{' '}
                          {prio.reminderDaysBefore === 0
                            ? 'Hari H'
                            : `H-${prio.reminderDaysBefore}`}
                        </span>
                      </div>

                      {prio.notes && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Catatan: {prio.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                      <div className="sm:text-right">
                        <span className="block text-[11px] text-slate-500">Estimasi Tagihan</span>
                        <span className="text-base font-bold text-[#111216] font-mono-tabular whitespace-nowrap">
                          {formatRupiah(prio.amount)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onTogglePaid(prio)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            prio.isPaid
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-white border-[#E5D7D2] text-[#111216] hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{prio.isPaid ? 'Lunas' : 'Tandai Lunas'}</span>
                        </button>

                        {!prio.isPaid && (
                          <button
                            type="button"
                            onClick={() => void onRecordAsExpense(prio)}
                            title="Catat tagihan ini sebagai pengeluaran dompet"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-[#FFF6F3] hover:bg-[#FCECE7] border border-[#EFE2DD] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Catat Bayar</span>
                          </button>
                        )}

                        {!prio.calendarEventId ? (
                          <>
                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() => void onSyncToCalendar(prio)}
                              title="Sinkronisasi otomatis lewat Google Calendar API (khusus akun Test User / Production)"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#7C4DFF] bg-[#F5F0FF] hover:bg-[#EAE0FF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              {isSyncing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Sync Otomatis</span>
                            </button>
                            <a
                              href={buildGoogleCalendarTemplateUrl(prio)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Buka Google Calendar langsung tanpa perlu izin OAuth"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-lg transition-colors whitespace-nowrap"
                            >
                              <ExternalLink className="w-3 h-3 text-[#F58549]" aria-hidden="true" />
                              <span>Tambah via Web Calendar</span>
                            </a>
                          </>
                        ) : (
                          <>
                            {isSafeHttpsUrl(prio.calendarHtmlLink) && (
                              <a
                                href={prio.calendarHtmlLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                <span>Di Calendar</span>
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() =>
                                setConfirmCalendarAction({ mode: 'update', priority: prio })
                              }
                              title="Perbarui jadwal di Google Calendar"
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-lg transition-colors whitespace-nowrap"
                            >
                              {isSyncing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>Sync</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() =>
                                setConfirmCalendarAction({ mode: 'delete', priority: prio })
                              }
                              title="Hapus event dari Google Calendar"
                              className="p-1.5 text-slate-500 hover:text-rose-600 bg-white hover:bg-rose-50 border border-[#E5D7D2] rounded-lg transition-colors"
                              aria-label={`Hapus event kalender untuk ${prio.title}`}
                            >
                              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDownloadIcs(prio)}
                          title="Unduh pengingat kalender (.ics)"
                          aria-label={`Unduh file kalender .ics untuk ${prio.title}`}
                          className="p-1.5 text-slate-500 hover:text-[#111216] bg-white hover:bg-slate-50 border border-[#E5D7D2] rounded-lg transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditForm(prio)}
                          aria-label={`Edit tagihan ${prio.title}`}
                          className="p-1.5 text-slate-500 hover:text-[#7C4DFF] bg-white hover:bg-[#F5F0FF] border border-[#E5D7D2] rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void onDeletePriority(prio.id)}
                          aria-label={`Hapus tagihan ${prio.title}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 bg-white hover:bg-rose-50 border border-[#E5D7D2] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {confirmCalendarAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#EFE2DD] p-6 shadow-2xl space-y-4">
            <h2 id="calendar-confirm-title" className="text-base font-bold text-[#111216]">
              {confirmCalendarAction.mode === 'update'
                ? 'Perbarui Event di Google Calendar?'
                : 'Hapus Event dari Google Calendar?'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {confirmCalendarAction.mode === 'update'
                ? `SnapKos akan memperbarui judul, nominal (${formatRupiah(
                    confirmCalendarAction.priority.amount
                  )}), tanggal jatuh tempo (${confirmCalendarAction.priority.dueDate}), dan pengingat pada event Google Calendar milikmu.`
                : `Event pengingat untuk "${confirmCalendarAction.priority.title}" akan dihapus dari Google Calendar milikmu. Catatan tagihan di SnapKos tetap tersimpan.`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCalendarAction(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmCalendarAction;
                  setConfirmCalendarAction(null);
                  if (target.mode === 'update') {
                    void onUpdateCalendarEvent(target.priority);
                  } else {
                    void onDeleteCalendarEvent(target.priority);
                  }
                }}
                className={`px-4 py-2 text-sm font-semibold text-white rounded-xl transition-opacity hover:opacity-95 ${
                  confirmCalendarAction.mode === 'delete'
                    ? 'bg-rose-600'
                    : 'bg-[#111216]'
                }`}
              >
                {confirmCalendarAction.mode === 'update'
                  ? 'Ya, Perbarui Calendar'
                  : 'Ya, Hapus Event'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
