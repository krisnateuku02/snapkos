import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bus,
  Coffee,
  MessageCircle,
  Package,
  ShoppingBasket,
  Utensils,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  clearInMemoryCalendarToken,
  connectGoogleCalendar,
  db,
  getCalendarAccessToken,
  logOut,
  onAuthStateChanged,
  signInWithGoogle,
  subscribeCalendarToken,
} from './firebase';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { ActiveTab, TopBar } from './components/TopBar';
import { UrgentPriorityAlert, WalletBar } from './components/WalletBar';
import { AnalyzerInputPanel } from './components/AnalyzerInputPanel';
import { AnalysisResultPanel } from './components/AnalysisResultPanel';
import { HistoryView } from './components/HistoryView';
import { SummaryView } from './components/SummaryView';
import { PrioritiesView, PriorityFormValues } from './components/PrioritiesView';
import { ChatAdvisorView } from './components/ChatAdvisorView';
import { SAMPLE_NOTE_TEXT } from './data/demoData';
import type {
  AnalysisRecord,
  ChatMessage,
  IncomeEntry,
  PriorityExpense,
  SourceType,
} from './types/expense';
import {
  buildFinancialChatContext,
  buildMutationLedger,
  computeWalletStats,
  formatRupiah,
  getLocalDateString,
  getPriorityDeadlineInfo,
  recalculateRecordTotals,
  sanitizeExpenseItemForFirestore,
  SanitizedAiPayload,
  sortPriorityExpenses,
} from './utils/expenseMath';
import {
  CalendarAuthError,
  createPriorityCalendarEvent,
  deletePriorityCalendarEvent,
  updatePriorityCalendarEvent,
} from './utils/googleCalendar';

function timestampToIso(value: unknown): string {
  if (value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export default function App() {
  return (
    <ErrorBoundary>
      <SnapKosWorkspace />
    </ErrorBoundary>
  );
}

function SnapKosWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [hasCalendarToken, setHasCalendarToken] = useState(
    () => Boolean(getCalendarAccessToken())
  );

  const [records, setRecords] = useState<AnalysisRecord[]>([]);
  const [incomes, setIncomes] = useState<IncomeEntry[]>([]);
  const [priorities, setPriorities] = useState<PriorityExpense[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('analisis');
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);

  const [noteText, setNoteText] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiErrorMessage, setApiErrorMessage] = useState('');

  const [isChatSending, setIsChatSending] = useState(false);
  const [chatErrorMessage, setChatErrorMessage] = useState('');

  const [syncingPriorityId, setSyncingPriorityId] = useState<string | null>(null);
  const [priorityStatusMsg, setPriorityStatusMsg] = useState('');
  const [priorityErrorMsg, setPriorityErrorMsg] = useState('');
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const notifiedTodayRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        clearInMemoryCalendarToken();
        setRecords([]);
        setIncomes([]);
        setPriorities([]);
        setChatMessages([]);
        setActiveRecordId(null);
      }
    });
    const unsubToken = subscribeCalendarToken((token) => {
      setHasCalendarToken(Boolean(token));
    });
    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;

    const incomesPath = `users/${uid}/incomes`;
    const incomesQuery = query(
      collection(db, incomesPath),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubIncomes = onSnapshot(
      incomesQuery,
      (snapshot) => {
        const list: IncomeEntry[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
            description: typeof d.description === 'string' ? d.description : 'Uang Masuk',
            amount: typeof d.amount === 'number' ? d.amount : 0,
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        });
        setIncomes(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, incomesPath)
    );

    const recordsPath = `users/${uid}/records`;
    const recordsQuery = query(
      collection(db, recordsPath),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsubRecords = onSnapshot(
      recordsQuery,
      (snapshot) => {
        const list: AnalysisRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
            title: typeof d.title === 'string' ? d.title : 'Pengeluaran',
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
            sourceType: (d.sourceType as SourceType) || 'text_note',
            merchantName: typeof d.merchantName === 'string' ? d.merchantName : undefined,
            noteText: typeof d.noteText === 'string' ? d.noteText : undefined,
            summaryMessage: typeof d.summaryMessage === 'string' ? d.summaryMessage : '',
            items: Array.isArray(d.items) ? d.items : [],
            tips: Array.isArray(d.tips) ? d.tips : [],
            totalExpense: typeof d.totalExpense === 'number' ? d.totalExpense : 0,
            impulsiveTotal: typeof d.impulsiveTotal === 'number' ? d.impulsiveTotal : 0,
            potentialMonthlySavings:
              typeof d.potentialMonthlySavings === 'number' ? d.potentialMonthlySavings : 0,
          };
        });
        setRecords(list);
        setActiveRecordId((prev) => {
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, recordsPath)
    );

    const prioritiesPath = `users/${uid}/priorities`;
    const prioritiesQuery = query(
      collection(db, prioritiesPath),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsubPriorities = onSnapshot(
      prioritiesQuery,
      (snapshot) => {
        const list: PriorityExpense[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
            title: typeof d.title === 'string' ? d.title : 'Tagihan Prioritas',
            amount: typeof d.amount === 'number' ? d.amount : 0,
            dueDate: typeof d.dueDate === 'string' ? d.dueDate : getLocalDateString(),
            reminderDaysBefore:
              typeof d.reminderDaysBefore === 'number' ? d.reminderDaysBefore : 3,
            category: d.category || 'Kebutuhan Pokok',
            notes: typeof d.notes === 'string' ? d.notes : undefined,
            isPaid: Boolean(d.isPaid),
            calendarEventId:
              typeof d.calendarEventId === 'string' ? d.calendarEventId : undefined,
            calendarHtmlLink:
              typeof d.calendarHtmlLink === 'string' ? d.calendarHtmlLink : undefined,
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        });
        setPriorities(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, prioritiesPath)
    );

    const chatsPath = `users/${uid}/chats`;
    const chatsQuery = query(
      collection(db, chatsPath),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsubChats = onSnapshot(
      chatsQuery,
      (snapshot) => {
        const list: ChatMessage[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: typeof d.id === 'string' ? d.id : docSnap.id,
            ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
            role: d.role === 'user' ? 'user' : 'model',
            text: typeof d.text === 'string' ? d.text : '',
            createdAt: timestampToIso(d.createdAt),
          };
        });
        setChatMessages(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, chatsPath)
    );

    return () => {
      unsubIncomes();
      unsubRecords();
      unsubPriorities();
      unsubChats();
    };
  }, [authReady, uid]);

  const todayStr = getLocalDateString();

  const urgentPriorities: UrgentPriorityAlert[] = useMemo(() => {
    return sortPriorityExpenses(priorities, todayStr)
      .filter((p) => !p.isPaid)
      .map((p) => {
        const info = getPriorityDeadlineInfo(p.dueDate, p.reminderDaysBefore, p.isPaid, todayStr);
        return { priority: p, info };
      })
      .filter(({ info }) => info.shouldNotify)
      .map(({ priority, info }) => ({
        id: priority.id,
        title: priority.title,
        amount: priority.amount,
        badgeLabel: info.badgeLabel,
        isOverdue: info.status === 'overdue',
      }));
  }, [priorities, todayStr]);

  // Trigger optional browser notification once per urgent priority item per day
  useEffect(() => {
    if (!uid || notificationPermission !== 'granted' || urgentPriorities.length === 0) {
      return;
    }
    for (const item of urgentPriorities) {
      const key = `${uid}:${item.id}:${todayStr}`;
      if (notifiedTodayRef.current.has(key)) continue;
      notifiedTodayRef.current.add(key);
      try {
        new Notification(`Pengingat SnapKos: ${item.title}`, {
          body: `Nominal ${formatRupiah(item.amount)} · Status: ${item.badgeLabel}`,
        });
      } catch {
        // Ignore blocked browser notification contexts
      }
    }
  }, [uid, notificationPermission, urgentPriorities, todayStr]);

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
    () => buildFinancialChatContext(incomes, records, priorities, todayStr),
    [incomes, records, priorities, todayStr]
  );

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Popup login ditutup sebelum selesai. Coba tekan Masuk dengan Google lagi.');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError('Domain aplikasi ini belum masuk Authorized Domains di Firebase Console.');
      } else if (msg.includes('popup-blocked')) {
        setAuthError('Popup login diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      } else {
        setAuthError('Gagal masuk dengan Google. Pastikan akun Google aktif dan popup tidak diblokir browser.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setActiveTab('analisis');
  };

  const handleAddIncome = async (amount: number, description: string) => {
    if (!uid) return;
    const id = makeDocId('inc');
    const docPath = `users/${uid}/incomes/${id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'incomes', id), {
        id,
        ownerId: uid,
        description: description.trim().slice(0, 120),
        amount: Math.round(amount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  };

  const handleEditIncome = async (
    incomeId: string,
    amount: number,
    description: string
  ) => {
    if (!uid) return;
    const docPath = `users/${uid}/incomes/${incomeId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'incomes', incomeId), {
        description: description.trim().slice(0, 120),
        amount: Math.round(amount),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  };

  const handleDeleteIncome = async (incomeId: string) => {
    if (!uid) return;
    const docPath = `users/${uid}/incomes/${incomeId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'incomes', incomeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  const handleNewAnalysis = () => {
    setActiveTab('analisis');
    setActiveRecordId(null);
    setNoteText('');
    setImagePreviewUrl('');
    setValidationError('');
    setApiErrorMessage('');
  };

  const handlePrefillSampleNote = () => {
    setNoteText(SAMPLE_NOTE_TEXT);
    setValidationError('');
    setApiErrorMessage('');
    setActiveTab('analisis');
  };

  const handleSubmitAnalyze = async () => {
    if (!user || !uid) return;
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
      const idToken = await user.getIdToken();
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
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

      const recordId = makeDocId('rec');
      const docPath = `users/${uid}/records/${recordId}`;

      const firestoreRecord: Record<string, unknown> = {
        id: recordId,
        ownerId: uid,
        title: payload.title.slice(0, 120),
        sourceType,
        summaryMessage: payload.summaryMessage.slice(0, 600),
        items: payload.items.slice(0, 100).map(sanitizeExpenseItemForFirestore),
        tips: payload.tips.slice(0, 3),
        totalExpense: payload.totalExpense,
        impulsiveTotal: payload.impulsiveTotal,
        potentialMonthlySavings: payload.potentialMonthlySavings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.merchantName) {
        firestoreRecord.merchantName = payload.merchantName.slice(0, 100);
      }
      if (trimmedNote) {
        firestoreRecord.noteText = trimmedNote.slice(0, 4000);
      }

      try {
        await setDoc(doc(db, 'users', uid, 'records', recordId), firestoreRecord);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }

      setActiveRecordId(recordId);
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
    if (!user || !uid) return;
    const trimmed = text.trim().slice(0, 2000);
    if (!trimmed) return;

    const priorHistory = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    const userMsgId = makeDocId('chatu');
    const userMsgPath = `users/${uid}/chats/${userMsgId}`;

    setChatErrorMessage('');
    setIsChatSending(true);

    try {
      await setDoc(doc(db, 'users', uid, 'chats', userMsgId), {
        id: userMsgId,
        ownerId: uid,
        role: 'user',
        text: trimmed,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      setIsChatSending(false);
      handleFirestoreError(error, OperationType.CREATE, userMsgPath);
    }

    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: trimmed,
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

      const replyText =
        typeof data?.reply === 'string' && data.reply.trim().length > 0
          ? data.reply.trim().slice(0, 6000)
          : 'Maaf bestie, SnapKos belum berhasil nyusun balasan. Coba tanya lagi ya!';
      const botMsgId = makeDocId('chatm');
      const botMsgPath = `users/${uid}/chats/${botMsgId}`;

      try {
        await setDoc(doc(db, 'users', uid, 'chats', botMsgId), {
          id: botMsgId,
          ownerId: uid,
          role: 'model',
          text: replyText,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, botMsgPath);
      }
    } catch {
      setChatErrorMessage(
        'Tidak dapat terhubung ke server Konsultasi AI. Pastikan koneksi aktif.'
      );
    } finally {
      setIsChatSending(false);
    }
  };

  const handleResetChat = async () => {
    if (!uid || chatMessages.length === 0) return;
    const chatsPath = `users/${uid}/chats`;
    try {
      const batch = writeBatch(db);
      for (const msg of chatMessages) {
        batch.delete(doc(db, 'users', uid, 'chats', msg.id));
      }
      await batch.commit();
      setChatErrorMessage('');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, chatsPath);
    }
  };

  const handleToggleImpulsive = async (recordId: string, itemId: string) => {
    if (!uid) return;
    const target = records.find((r) => r.id === recordId);
    if (!target) return;

    const updatedItems = target.items.map((item) => {
      if (item.id !== itemId) {
        return sanitizeExpenseItemForFirestore(item);
      }
      const nextImpulsive = !item.isImpulsive;
      return sanitizeExpenseItemForFirestore({
        ...item,
        isImpulsive: nextImpulsive,
        impulsiveReason: nextImpulsive
          ? item.impulsiveReason ?? 'Ditandai manual sebagai pengeluaran yang bisa dihemat.'
          : undefined,
      });
    });
    const totals = recalculateRecordTotals(updatedItems, target.tips);
    const docPath = `users/${uid}/records/${recordId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'records', recordId), {
        items: updatedItems,
        totalExpense: totals.totalExpense,
        impulsiveTotal: totals.impulsiveTotal,
        potentialMonthlySavings: totals.potentialMonthlySavings,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  };

  const handleDeleteItem = async (recordId: string, itemId: string) => {
    if (!uid) return;
    const target = records.find((r) => r.id === recordId);
    if (!target) return;

    const updatedItems = target.items
      .filter((item) => item.id !== itemId)
      .map(sanitizeExpenseItemForFirestore);
    const totals = recalculateRecordTotals(updatedItems, target.tips);
    const docPath = `users/${uid}/records/${recordId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'records', recordId), {
        items: updatedItems,
        totalExpense: totals.totalExpense,
        impulsiveTotal: totals.impulsiveTotal,
        potentialMonthlySavings: totals.potentialMonthlySavings,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!uid) return;
    const docPath = `users/${uid}/records/${recordId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'records', recordId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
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

  // Priority Expenses & Calendar Handlers
  const handleCreatePriority = async (values: PriorityFormValues) => {
    if (!uid) return;
    const id = makeDocId('prio');
    const docPath = `users/${uid}/priorities/${id}`;
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      title: values.title.trim().slice(0, 120),
      amount: Math.round(values.amount),
      dueDate: values.dueDate,
      reminderDaysBefore: Math.min(30, Math.max(0, Math.round(values.reminderDaysBefore))),
      category: values.category,
      isPaid: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (values.notes && values.notes.trim().length > 0) {
      payload.notes = values.notes.trim().slice(0, 300);
    }

    try {
      await setDoc(doc(db, 'users', uid, 'priorities', id), payload);
      setPriorityErrorMsg('');
      setPriorityStatusMsg(`Tagihan "${values.title}" berhasil ditambahkan.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  };

  const handleUpdatePriority = async (priorityId: string, values: PriorityFormValues) => {
    if (!uid) return;
    const docPath = `users/${uid}/priorities/${priorityId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'priorities', priorityId), {
        title: values.title.trim().slice(0, 120),
        amount: Math.round(values.amount),
        dueDate: values.dueDate,
        reminderDaysBefore: Math.min(30, Math.max(0, Math.round(values.reminderDaysBefore))),
        category: values.category,
        notes: values.notes && values.notes.trim().length > 0 ? values.notes.trim().slice(0, 300) : deleteField(),
        updatedAt: serverTimestamp(),
      });
      setPriorityErrorMsg('');
      setPriorityStatusMsg(`Tagihan "${values.title}" berhasil diperbarui.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  };

  const handleTogglePriorityPaid = async (priority: PriorityExpense) => {
    if (!uid) return;
    const docPath = `users/${uid}/priorities/${priority.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'priorities', priority.id), {
        isPaid: !priority.isPaid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  };

  const handleDeletePriority = async (priorityId: string) => {
    if (!uid) return;
    const docPath = `users/${uid}/priorities/${priorityId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'priorities', priorityId));
      setPriorityStatusMsg('Tagihan prioritas dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  const handleRecordPriorityAsExpense = async (priority: PriorityExpense) => {
    if (!uid) return;
    const recId = makeDocId('rec');
    const recPath = `users/${uid}/records/${recId}`;
    const prioPath = `users/${uid}/priorities/${priority.id}`;

    try {
      // Read the current bill and write both changes in one transaction.
      // Concurrent clicks cannot create duplicate expense records.
      await runTransaction(db, async (transaction) => {
        const priorityRef = doc(db, 'users', uid, 'priorities', priority.id);
        const prioritySnapshot = await transaction.get(priorityRef);
        if (!prioritySnapshot.exists()) {
          throw new Error('Tagihan tidak ditemukan. Muat ulang halaman lalu coba lagi.');
        }
        if (prioritySnapshot.data().isPaid === true) {
          throw new Error('Tagihan ini sudah ditandai lunas.');
        }

        const recordRef = doc(db, 'users', uid, 'records', recId);
        transaction.set(recordRef, {
          id: recId,
          ownerId: uid,
          title: `Bayar Prioritas: ${priority.title}`.slice(0, 120),
          sourceType: 'text_note',
          noteText: `Pembayaran tagihan prioritas (${priority.dueDate})`,
          summaryMessage: `Pembayaran kewajiban prioritas "${priority.title}" sebesar ${formatRupiah(
            priority.amount
          )} telah dicatat ke pengeluaran dompet.`,
          items: [
            {
              id: makeDocId('item'),
              name: priority.title.slice(0, 120),
              quantity: 1,
              unitPrice: priority.amount,
              totalPrice: priority.amount,
              category: priority.category,
              isImpulsive: false,
            },
          ],
          tips: [],
          totalExpense: priority.amount,
          impulsiveTotal: 0,
          potentialMonthlySavings: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        transaction.update(priorityRef, {
          isPaid: true,
          updatedAt: serverTimestamp(),
        });
      });
      setPriorityErrorMsg('');
      setPriorityStatusMsg(
        `"${priority.title}" ditandai lunas dan otomatis dicatat sebagai pengeluaran.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, prioPath);
    }
  };

  const ensureCalendarAccessToken = async (): Promise<string> => {
    const existing = getCalendarAccessToken();
    if (existing) return existing;
    return connectGoogleCalendar();
  };

  const formatCalendarConnectError = (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('access_denied') || msg.includes('popup-closed-by-user')) {
      return 'Akun Google ini belum terdaftar sebagai Test User di Google Cloud Console (mode Testing). Kamu tetap bisa pakai tombol "Tambah via Web Calendar" di tiap tagihan (langsung buka Google Calendar tanpa izin OAuth) atau unduh .ics.';
    }
    if (msg.includes('popup-blocked')) {
      return 'Popup izin Google Calendar diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.';
    }
    if (msg.startsWith('{"error":')) {
      return 'Event Calendar sudah dibuat, tapi gagal menyimpan tautan ke database SnapKos. Coba muat ulang halaman dan tekan Sync Otomatis lagi.';
    }
    return msg || fallback;
  };

  const handleConnectCalendar = async () => {
    setPriorityErrorMsg('');
    setPriorityStatusMsg('');
    try {
      await connectGoogleCalendar();
      setPriorityStatusMsg('Google Calendar berhasil dihubungkan.');
    } catch (err) {
      setPriorityErrorMsg(
        formatCalendarConnectError(
          err,
          'Gagal menghubungkan Google Calendar. Pastikan popup diizinkan.'
        )
      );
    }
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      setPriorityStatusMsg('Notifikasi browser untuk pengingat deadline sudah aktif.');
    } else if (result === 'denied') {
      setPriorityErrorMsg(
        'Izin notifikasi browser ditolak. Kamu tetap bisa pakai pengingat Google Calendar atau unduh file .ics.'
      );
    }
  };

  const handleSyncToCalendar = async (priority: PriorityExpense) => {
    if (!uid) return;
    setSyncingPriorityId(priority.id);
    setPriorityErrorMsg('');
    setPriorityStatusMsg('');
    try {
      let token = await ensureCalendarAccessToken();
      let synced;
      try {
        synced = await createPriorityCalendarEvent(token, priority);
      } catch (err) {
        if (err instanceof CalendarAuthError) {
          token = await connectGoogleCalendar();
          synced = await createPriorityCalendarEvent(token, priority);
        } else {
          throw err;
        }
      }

      const prioPath = `users/${uid}/priorities/${priority.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'priorities', priority.id), {
          calendarEventId: synced.eventId,
          calendarHtmlLink: synced.htmlLink ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, prioPath);
      }
      setPriorityStatusMsg(
        `Pengingat "${priority.title}" berhasil disimpan ke Google Calendar.`
      );
    } catch (err) {
      setPriorityErrorMsg(
        formatCalendarConnectError(
          err,
          'Gagal menyimpan pengingat ke Google Calendar.'
        )
      );
    } finally {
      setSyncingPriorityId(null);
    }
  };

  const handleUpdateCalendarEvent = async (priority: PriorityExpense) => {
    if (!uid || !priority.calendarEventId) return;
    setSyncingPriorityId(priority.id);
    setPriorityErrorMsg('');
    setPriorityStatusMsg('');
    try {
      let token = await ensureCalendarAccessToken();
      let synced;
      try {
        synced = await updatePriorityCalendarEvent(token, priority.calendarEventId, priority);
      } catch (err) {
        if (err instanceof CalendarAuthError) {
          token = await connectGoogleCalendar();
          synced = await updatePriorityCalendarEvent(token, priority.calendarEventId, priority);
        } else {
          throw err;
        }
      }

      const prioPath = `users/${uid}/priorities/${priority.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'priorities', priority.id), {
          calendarEventId: synced.eventId,
          calendarHtmlLink: synced.htmlLink ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, prioPath);
      }
      setPriorityStatusMsg(`Event Google Calendar "${priority.title}" berhasil diperbarui.`);
    } catch (err) {
      setPriorityErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui event Google Calendar.'
      );
    } finally {
      setSyncingPriorityId(null);
    }
  };

  const handleDeleteCalendarEvent = async (priority: PriorityExpense) => {
    if (!uid || !priority.calendarEventId) return;
    setSyncingPriorityId(priority.id);
    setPriorityErrorMsg('');
    setPriorityStatusMsg('');
    try {
      let token = await ensureCalendarAccessToken();
      try {
        await deletePriorityCalendarEvent(token, priority.calendarEventId);
      } catch (err) {
        if (err instanceof CalendarAuthError) {
          token = await connectGoogleCalendar();
          await deletePriorityCalendarEvent(token, priority.calendarEventId);
        } else {
          throw err;
        }
      }

      const prioPath = `users/${uid}/priorities/${priority.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'priorities', priority.id), {
          calendarEventId: deleteField(),
          calendarHtmlLink: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, prioPath);
      }
      setPriorityStatusMsg(
        `Event "${priority.title}" berhasil dihapus dari Google Calendar.`
      );
    } catch (err) {
      setPriorityErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus event dari Google Calendar.'
      );
    } finally {
      setSyncingPriorityId(null);
    }
  };

  if (!authReady || !user) {
    return (
      <AuthGate
        authReady={authReady}
        isSigningIn={isSigningIn}
        errorMessage={authError}
        onSignIn={() => void handleGoogleSignIn()}
      />
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-[#7B4AE2] via-[#C86D8D] to-[#F38654] p-2.5 sm:p-5 lg:p-7">
      <div className="max-w-[1320px] mx-auto rounded-[22px] sm:rounded-[28px] bg-[#FFF6F3] shadow-2xl shadow-purple-950/20 overflow-hidden flex flex-col min-h-[calc(100vh-3.5rem)]">
        <TopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onNewAnalysis={handleNewAnalysis}
          historyCount={records.length}
          urgentPriorityCount={urgentPriorities.length}
          userDisplayName={user.displayName ?? ''}
          userEmail={user.email ?? ''}
          onSignOut={() => void handleSignOut()}
        />

        <main className="flex-1 min-w-0 px-3.5 sm:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
          {(activeTab === 'analisis' || activeTab === 'ringkasan') && (
            <WalletBar
              wallet={walletStats}
              incomes={incomes}
              urgentPriorities={urgentPriorities}
              mutationCount={mutationLedger.length}
              onAddIncome={handleAddIncome}
              onEditIncome={handleEditIncome}
              onDeleteIncome={handleDeleteIncome}
              onOpenMutations={activeTab === 'analisis' ? handleOpenMutations : undefined}
              onOpenPriorities={() => setActiveTab('prioritas')}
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
                  onLoadDemo={handlePrefillSampleNote}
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
              onEditIncome={handleEditIncome}
              onDeleteIncome={handleDeleteIncome}
            />
          )}

          {activeTab === 'prioritas' && (
            <PrioritiesView
              priorities={priorities}
              hasCalendarToken={hasCalendarToken}
              notificationPermission={notificationPermission}
              syncingPriorityId={syncingPriorityId}
              statusMessage={priorityStatusMsg}
              errorMessage={priorityErrorMsg}
              onDismissMessages={() => {
                setPriorityStatusMsg('');
                setPriorityErrorMsg('');
              }}
              onConnectCalendar={handleConnectCalendar}
              onRequestBrowserNotifications={handleRequestBrowserNotifications}
              onCreatePriority={handleCreatePriority}
              onUpdatePriority={handleUpdatePriority}
              onTogglePaid={handleTogglePriorityPaid}
              onDeletePriority={handleDeletePriority}
              onRecordAsExpense={handleRecordPriorityAsExpense}
              onSyncToCalendar={handleSyncToCalendar}
              onUpdateCalendarEvent={handleUpdateCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
            />
          )}

          {activeTab === 'konsultasi' && (
            <ChatAdvisorView
              messages={chatMessages}
              financialContext={financialChatContext}
              isSending={isChatSending}
              errorMessage={chatErrorMessage}
              onSendMessage={handleSendChatMessage}
              onResetChat={() => void handleResetChat()}
              onDismissError={() => setChatErrorMessage('')}
            />
          )}
        </main>

        <footer className="bg-white border-t border-[#F1E4DF] px-4 sm:px-8 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-slate-700 text-center">
            <span>
              <strong className="font-semibold text-[#111216]">5 kategori pengeluaran otomatis</strong>{' '}
              — ruang akun terisolasi, tagihan prioritas &amp; pengingat Google Calendar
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
