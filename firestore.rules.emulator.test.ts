import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-snapkos',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

test('Firestore rules isolate each user and enforce valid income writes', async () => {
  const userA = testEnv.authenticatedContext('userA_123', {
    email_verified: true,
  }).firestore();
  const userB = testEnv.authenticatedContext('userB_456', {
    email_verified: true,
  }).firestore();

  const incomeA = doc(userA, 'users/userA_123/incomes/inc_1');
  await assertSucceeds(setDoc(incomeA, {
    id: 'inc_1',
    ownerId: 'userA_123',
    description: 'Kiriman bulanan',
    amount: 1500000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertFails(getDoc(doc(userB, 'users/userA_123/incomes/inc_1')));
  await assertSucceeds(getDocs(collection(userA, 'users/userA_123/incomes')));
  await assertFails(getDocs(collection(userB, 'users/userA_123/incomes')));
  await assertSucceeds(updateDoc(incomeA, {
    description: 'Kiriman diperbarui',
    amount: 1600000,
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(incomeA, {
    ownerId: 'userB_456',
    updatedAt: serverTimestamp(),
  }));
  await assertFails(deleteDoc(doc(userB, 'users/userA_123/incomes/inc_1')));
  await assertFails(setDoc(doc(userB, 'users/userA_123/incomes/inc_attack'), {
    id: 'inc_attack',
    ownerId: 'userA_123',
    description: 'Cross-tenant write',
    amount: 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertFails(setDoc(doc(userA, 'users/userA_123/incomes/inc_bad'), {
    id: 'inc_bad',
    ownerId: 'userA_123',
    description: 'Invalid amount',
    amount: -1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertFails(setDoc(doc(userA, 'users/userA_123/incomes/inc_extra'), {
    id: 'inc_extra',
    ownerId: 'userA_123',
    description: 'Unexpected field',
    amount: 100000,
    isAdmin: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  const unverified = testEnv.authenticatedContext('unverified_123', {
    email_verified: false,
  }).firestore();
  await assertFails(setDoc(doc(unverified, 'users/unverified_123/incomes/inc_1'), {
    id: 'inc_1',
    ownerId: 'unverified_123',
    description: 'Unverified user',
    amount: 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});


test('records, priorities, and chat documents are isolated and validated', async () => {
  const userA = testEnv.authenticatedContext('userA_123', {
    email_verified: true,
  }).firestore();
  const userB = testEnv.authenticatedContext('userB_456', {
    email_verified: true,
  }).firestore();

  const recordRef = doc(userA, 'users/userA_123/records/rec_1');
  await assertSucceeds(setDoc(recordRef, {
    id: 'rec_1',
    ownerId: 'userA_123',
    title: 'Belanja kebutuhan',
    sourceType: 'text_note',
    summaryMessage: 'Catatan pengeluaran.',
    items: [{
      id: 'item_1',
      name: 'Beras',
      quantity: 1,
      unitPrice: 50000,
      totalPrice: 50000,
      category: 'Kebutuhan Pokok',
      isImpulsive: false,
    }],
    tips: [],
    totalExpense: 50000,
    impulsiveTotal: 0,
    potentialMonthlySavings: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(userB, 'users/userA_123/records/rec_1')));
  await assertSucceeds(getDocs(collection(userA, 'users/userA_123/records')));
  await assertFails(getDocs(collection(userB, 'users/userA_123/records')));
  await assertSucceeds(updateDoc(recordRef, {
    totalExpense: 55000,
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(recordRef, {
    ownerId: 'userB_456',
    updatedAt: serverTimestamp(),
  }));
  await assertFails(deleteDoc(doc(userB, 'users/userA_123/records/rec_1')));
  await assertSucceeds(deleteDoc(recordRef));

  const priorityRef = doc(userA, 'users/userA_123/priorities/prio_1');
  await assertSucceeds(setDoc(priorityRef, {
    id: 'prio_1',
    ownerId: 'userA_123',
    title: 'Bayar kos',
    amount: 750000,
    dueDate: '2026-12-20',
    reminderDaysBefore: 3,
    category: 'Kebutuhan Pokok',
    isPaid: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(userA, 'users/userA_123/priorities/prio_too_high'), {
    id: 'prio_too_high',
    ownerId: 'userA_123',
    title: 'Nominal tidak wajar',
    amount: 1000000001,
    dueDate: '2026-12-20',
    reminderDaysBefore: 3,
    category: 'Kebutuhan Pokok',
    isPaid: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(userB, 'users/userA_123/priorities/prio_1')));

  await assertSucceeds(updateDoc(priorityRef, {
    isPaid: true,
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(priorityRef, {
    ownerId: 'userB_456',
    updatedAt: serverTimestamp(),
  }));

  const chatRef = doc(userA, 'users/userA_123/chats/chat_1');
  await assertSucceeds(setDoc(chatRef, {
    id: 'chat_1',
    ownerId: 'userA_123',
    role: 'user',
    text: 'Bagaimana cara mengatur uang bulanan?',
    createdAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(userB, 'users/userA_123/chats/chat_1')));
  await assertFails(updateDoc(chatRef, {
    text: 'Pesan diubah',
  }));
  await assertFails(deleteDoc(doc(userB, 'users/userA_123/chats/chat_1')));
  await assertSucceeds(deleteDoc(chatRef));
});

test('unauthenticated clients cannot read or write user data', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'users/userA_123/incomes/inc_1')));
  await assertFails(setDoc(doc(db, 'users/userA_123/incomes/inc_unauth'), {
    id: 'inc_unauth',
    ownerId: 'userA_123',
    description: 'Unauthenticated write',
    amount: 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});
