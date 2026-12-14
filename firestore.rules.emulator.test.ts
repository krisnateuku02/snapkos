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
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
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
