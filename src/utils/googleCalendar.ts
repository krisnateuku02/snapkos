import type { PriorityExpense } from '../types/expense';
import { addDaysToDateString, formatRupiah } from './expenseMath';
import { isSafeHttpsUrl } from './securityHelpers';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export interface CalendarSyncResult {
  eventId: string;
  htmlLink?: string;
}

export class CalendarAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendarAuthError';
  }
}

export function buildPriorityCalendarEventBody(priority: PriorityExpense) {
  const endDate = addDaysToDateString(priority.dueDate, 1);
  const reminderMinutes = Math.min(
    40320,
    Math.max(10, Math.round(priority.reminderDaysBefore) * 1440)
  );

  const overrides: Array<{ method: 'popup' | 'email'; minutes: number }> = [
    { method: 'popup', minutes: reminderMinutes },
    { method: 'email', minutes: Math.min(40320, Math.max(60, reminderMinutes)) },
  ];

  if (reminderMinutes !== 60) {
    overrides.push({ method: 'popup', minutes: 60 });
  }

  const descriptionLines = [
    `Pengingat Tagihan Prioritas SnapKos`,
    `Nominal: ${formatRupiah(priority.amount)}`,
    `Kategori: ${priority.category}`,
    `Jatuh Tempo: ${priority.dueDate}`,
    priority.notes ? `Catatan: ${priority.notes}` : '',
  ].filter(Boolean);

  return {
    summary: `[SnapKos] ${priority.title} (${formatRupiah(priority.amount)})`,
    description: descriptionLines.join('\n'),
    start: { date: priority.dueDate },
    end: { date: endDate },
    reminders: {
      useDefault: false,
      overrides,
    },
  };
}

export async function createPriorityCalendarEvent(
  accessToken: string,
  priority: PriorityExpense
): Promise<CalendarSyncResult> {
  const response = await fetch(CALENDAR_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildPriorityCalendarEventBody(priority)),
  });

  if (response.status === 401 || response.status === 403) {
    throw new CalendarAuthError('Sesi izin Google Calendar berakhir. Hubungkan ulang Google Calendar.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.id !== 'string') {
    const errMsg =
      typeof data?.error?.message === 'string'
        ? data.error.message
        : 'Gagal menyimpan pengingat ke Google Calendar.';
    throw new Error(errMsg);
  }

  return {
    eventId: data.id,
    htmlLink: isSafeHttpsUrl(data.htmlLink) ? data.htmlLink : undefined,
  };
}

export async function updatePriorityCalendarEvent(
  accessToken: string,
  eventId: string,
  priority: PriorityExpense
): Promise<CalendarSyncResult> {
  const response = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildPriorityCalendarEventBody(priority)),
  });

  if (response.status === 401 || response.status === 403) {
    throw new CalendarAuthError('Sesi izin Google Calendar berakhir. Hubungkan ulang Google Calendar.');
  }

  if (response.status === 404) {
    return createPriorityCalendarEvent(accessToken, priority);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.id !== 'string') {
    const errMsg =
      typeof data?.error?.message === 'string'
        ? data.error.message
        : 'Gagal memperbarui pengingat di Google Calendar.';
    throw new Error(errMsg);
  }

  return {
    eventId: data.id,
    htmlLink: isSafeHttpsUrl(data.htmlLink) ? data.htmlLink : undefined,
  };
}

export async function deletePriorityCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  const response = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new CalendarAuthError('Sesi izin Google Calendar berakhir. Hubungkan ulang Google Calendar.');
  }

  if (!response.ok && response.status !== 404 && response.status !== 410) {
    const data = await response.json().catch(() => ({}));
    const errMsg =
      typeof data?.error?.message === 'string'
        ? data.error.message
        : 'Gagal menghapus event dari Google Calendar.';
    throw new Error(errMsg);
  }
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function generatePriorityIcsContent(priority: PriorityExpense): string {
  const dtStart = priority.dueDate.replace(/-/g, '');
  const dtEnd = addDaysToDateString(priority.dueDate, 1).replace(/-/g, '');
  const safeDays = Math.min(30, Math.max(0, Math.round(priority.reminderDaysBefore)));
  const uid = `${priority.id}@snapkos.app`;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const summary = escapeIcsText(`[SnapKos] ${priority.title} (${formatRupiah(priority.amount)})`);
  const description = escapeIcsText(
    `Tagihan Prioritas SnapKos\nNominal: ${formatRupiah(priority.amount)}\nKategori: ${priority.category}${priority.notes ? `\nCatatan: ${priority.notes}` : ''}`
  );

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SnapKos//Priority Reminder//ID',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    `TRIGGER:-P${safeDays}D`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildGoogleCalendarTemplateUrl(priority: PriorityExpense): string {
  const dtStart = priority.dueDate.replace(/-/g, '');
  const dtEnd = addDaysToDateString(priority.dueDate, 1).replace(/-/g, '');
  const reminderText =
    priority.reminderDaysBefore === 0 ? 'Hari H' : `H-${priority.reminderDaysBefore} hari`;

  const details = [
    'Pengingat Tagihan Prioritas SnapKos',
    `Nominal: ${formatRupiah(priority.amount)}`,
    `Kategori: ${priority.category}`,
    `Target Pengingat: ${reminderText} sebelum jatuh tempo`,
    priority.notes ? `Catatan: ${priority.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[SnapKos] ${priority.title} (${formatRupiah(priority.amount)})`,
    dates: `${dtStart}/${dtEnd}`,
    details,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
