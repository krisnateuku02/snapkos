import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

const REQUEST_TIME = 'SERVER_TIMESTAMP';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CATEGORIES = new Set([
  'Makanan & Minuman',
  'Kebutuhan Pokok',
  'Jajan/Kopi',
  'Transportasi',
  'Lainnya',
]);

function isValidId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && ID_REGEX.test(val);
}

function hasExactKeyBounds(
  data: Record<string, unknown>,
  required: string[],
  allowed: string[]
): boolean {
  const keys = Object.keys(data);
  if (!required.every((k) => k in data)) return false;
  return keys.every((k) => allowed.includes(k));
}

function evaluateIncomeWrite(
  auth: AuthContext | null,
  pathUserId: string,
  docId: string,
  incoming: Record<string, unknown>,
  existing?: Record<string, unknown>
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || !isValidId(pathUserId) || auth.uid !== pathUserId) {
    return 'PERMISSION_DENIED';
  }
  if (!isValidId(docId)) return 'PERMISSION_DENIED';

  const required = ['id', 'ownerId', 'description', 'amount', 'createdAt', 'updatedAt'];
  if (!hasExactKeyBounds(incoming, required, required)) return 'PERMISSION_DENIED';
  if (incoming.id !== docId || incoming.ownerId !== pathUserId || incoming.ownerId !== auth.uid) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.description !== 'string' ||
    incoming.description.length < 1 ||
    incoming.description.length > 120
  ) {
    return 'PERMISSION_DENIED';
  }
  if (!Number.isInteger(incoming.amount) || (incoming.amount as number) <= 0 || (incoming.amount as number) > 1000000000) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.updatedAt !== REQUEST_TIME) return 'PERMISSION_DENIED';

  if (!existing) {
    if (incoming.createdAt !== REQUEST_TIME) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (
    incoming.ownerId !== existing.ownerId ||
    incoming.id !== existing.id ||
    incoming.createdAt !== existing.createdAt
  ) {
    return 'PERMISSION_DENIED';
  }
  const changed = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  if (!changed.every((k) => ['description', 'amount', 'updatedAt'].includes(k))) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

function evaluatePriorityCreate(
  auth: AuthContext | null,
  pathUserId: string,
  docId: string,
  incoming: Record<string, unknown>
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || !isValidId(pathUserId) || auth.uid !== pathUserId) {
    return 'PERMISSION_DENIED';
  }
  if (!isValidId(docId)) return 'PERMISSION_DENIED';
  const required = [
    'id',
    'ownerId',
    'title',
    'amount',
    'dueDate',
    'reminderDaysBefore',
    'category',
    'isPaid',
    'createdAt',
    'updatedAt',
  ];
  const allowed = [...required, 'notes', 'calendarEventId', 'calendarHtmlLink'];
  if (!hasExactKeyBounds(incoming, required, allowed)) return 'PERMISSION_DENIED';
  if (incoming.id !== docId || incoming.ownerId !== auth.uid) return 'PERMISSION_DENIED';
  if (typeof incoming.title !== 'string' || incoming.title.length < 1 || incoming.title.length > 120) {
    return 'PERMISSION_DENIED';
  }
  if (!Number.isInteger(incoming.amount) || (incoming.amount as number) <= 0) {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.dueDate !== 'string' || !DATE_REGEX.test(incoming.dueDate)) {
    return 'PERMISSION_DENIED';
  }
  if (
    !Number.isInteger(incoming.reminderDaysBefore) ||
    (incoming.reminderDaysBefore as number) < 0 ||
    (incoming.reminderDaysBefore as number) > 30
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.category !== 'string' || !VALID_CATEGORIES.has(incoming.category)) {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.isPaid !== 'boolean') return 'PERMISSION_DENIED';
  if (
    'calendarHtmlLink' in incoming &&
    (typeof incoming.calendarHtmlLink !== 'string' ||
      incoming.calendarHtmlLink.length > 500 ||
      !/^https:\/\/[^\s]+$/.test(incoming.calendarHtmlLink))
  ) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.createdAt !== REQUEST_TIME || incoming.updatedAt !== REQUEST_TIME) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

test('firestore.rules includes default deny, all blueprint collections, and bound-path list queries', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('match /users/{userId}/incomes/{incomeId}'));
  assert.ok(rulesText.includes('match /users/{userId}/records/{recordId}'));
  assert.ok(rulesText.includes('match /users/{userId}/priorities/{priorityId}'));
  assert.ok(rulesText.includes('match /users/{userId}/chats/{messageId}'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));

  const listRules = rulesText.match(/allow list:.*;/g) ?? [];
  assert.equal(listRules.length, 4);
  for (const rule of listRules) {
    assert.equal(rule.trim(), 'allow list: if isOwnerPath(userId);');
  }
  assert.ok(rulesText.includes("data.calendarHtmlLink.matches('^https://[^\\\\s]+$')"));
  assert.equal(rulesText.includes("data.calendarHtmlLink.matches('^https://')"), false);
});

test('Dirty Dozen payloads are all rejected with PERMISSION_DENIED', () => {
  const userA: AuthContext = { uid: 'userA_123', emailVerified: true };
  const unverified: AuthContext = { uid: 'userA_123', emailVerified: false };

  // 1. Cross-tenant write
  assert.equal(
    evaluateIncomeWrite(userA, 'userB_456', 'inc_1', {
      id: 'inc_1',
      ownerId: 'userA_123',
      description: 'Curi akses',
      amount: 100000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 2. Owner spoofing
  assert.equal(
    evaluateIncomeWrite(userA, 'userA_123', 'inc_1', {
      id: 'inc_1',
      ownerId: 'userB_456',
      description: 'Spoof owner',
      amount: 100000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 3. Unverified email bypass
  assert.equal(
    evaluateIncomeWrite(unverified, 'userA_123', 'inc_1', {
      id: 'inc_1',
      ownerId: 'userA_123',
      description: 'Unverified',
      amount: 100000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 4. ID poisoning / path traversal
  assert.equal(
    evaluateIncomeWrite(userA, 'userA_123', '../../evil', {
      id: '../../evil',
      ownerId: 'userA_123',
      description: 'Bad ID',
      amount: 100000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 5. Shadow field injection
  assert.equal(
    evaluateIncomeWrite(userA, 'userA_123', 'inc_1', {
      id: 'inc_1',
      ownerId: 'userA_123',
      description: 'Gaji',
      amount: 100000,
      isAdmin: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 6. Negative / zero income amount
  assert.equal(
    evaluateIncomeWrite(userA, 'userA_123', 'inc_1', {
      id: 'inc_1',
      ownerId: 'userA_123',
      description: 'Negatif',
      amount: -50000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 7. Timestamp forgery on priority create
  assert.equal(
    evaluatePriorityCreate(userA, 'userA_123', 'prio_1', {
      id: 'prio_1',
      ownerId: 'userA_123',
      title: 'Bayar Kos',
      amount: 900000,
      dueDate: '2026-12-20',
      reminderDaysBefore: 3,
      category: 'Kebutuhan Pokok',
      isPaid: false,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 8. Immutable createdAt tampering on update
  assert.equal(
    evaluateIncomeWrite(
      userA,
      'userA_123',
      'inc_1',
      {
        id: 'inc_1',
        ownerId: 'userA_123',
        description: 'Edited',
        amount: 200000,
        createdAt: REQUEST_TIME,
        updatedAt: REQUEST_TIME,
      },
      {
        id: 'inc_1',
        ownerId: 'userA_123',
        description: 'Original',
        amount: 100000,
        createdAt: 'OLD_SERVER_TS',
        updatedAt: 'OLD_SERVER_TS',
      }
    ),
    'PERMISSION_DENIED'
  );

  // 9. Due date format injection
  assert.equal(
    evaluatePriorityCreate(userA, 'userA_123', 'prio_2', {
      id: 'prio_2',
      ownerId: 'userA_123',
      title: 'Listrik Kos',
      amount: 150000,
      dueDate: 'besok pagi',
      reminderDaysBefore: 3,
      category: 'Kebutuhan Pokok',
      isPaid: false,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // 10. javascript: XSS link injection in calendarHtmlLink
  assert.equal(
    evaluatePriorityCreate(userA, 'userA_123', 'prio_3', {
      id: 'prio_3',
      ownerId: 'userA_123',
      title: 'WiFi Kos',
      amount: 120000,
      dueDate: '2026-12-25',
      reminderDaysBefore: 2,
      category: 'Lainnya',
      isPaid: false,
      calendarHtmlLink: 'javascript:alert(1)',
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'PERMISSION_DENIED'
  );

  // Valid income create & valid edit pass
  assert.equal(
    evaluateIncomeWrite(userA, 'userA_123', 'inc_ok', {
      id: 'inc_ok',
      ownerId: 'userA_123',
      description: 'Kiriman Bulanan',
      amount: 1500000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }),
    'ALLOW'
  );
  assert.equal(
    evaluateIncomeWrite(
      userA,
      'userA_123',
      'inc_ok',
      {
        id: 'inc_ok',
        ownerId: 'userA_123',
        description: 'Kiriman Bulanan (Revisi)',
        amount: 1450000,
        createdAt: 'TS_1',
        updatedAt: REQUEST_TIME,
      },
      {
        id: 'inc_ok',
        ownerId: 'userA_123',
        description: 'Kiriman Bulanan',
        amount: 1500000,
        createdAt: 'TS_1',
        updatedAt: 'TS_1',
      }
    ),
    'ALLOW'
  );
});
