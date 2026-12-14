# SnapKos Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: Every document lives strictly under `/users/{userId}/(incomes|records|priorities|chats)/{docId}`. Only an authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid` can read, list, create, update, or delete records in that namespace.
2. **Identity & Immutable Ownership**: `id`, `ownerId`, and `createdAt` are immutable once written. `id` must equal the path document ID (`{incomeId}`, `{recordId}`, `{priorityId}`, `{messageId}`) and match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
3. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time` (server timestamps).
4. **No Shadow Fields or Value Poisoning**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)` matching `firebase-blueprint.json`; every update enforces `isValid[Entity](incoming())` plus explicit action-based `affectedKeys().hasOnly(...)`. Every string has `.size()` bounds; arrays (`items <= 100`, `tips <= 3`) have strict upper limits and element-type validation; external calendar links must start with `https://`.
5. **No Oversized Blobs**: Base64 receipt image previews are never stored in Firestore documents.
6. **Verified Server API Proxy**: `/api/analyze` and `/api/chat` verify a valid `Authorization: Bearer <Firebase ID Token>` signed by Google's securetoken keys (`aud === projectId`, `iss === https://securetoken.google.com/<projectId>`, `email_verified === true`) before calling Gemini.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED / 401)
1. **Cross-Tenant Read/List**: User A (`uidA`) queries `/users/uidB/incomes` or reads `/users/uidB/priorities/p1`.
2. **Owner Spoofing on Create**: User A writes `/users/uidA/incomes/inc1` with `ownerId: "uidB"`.
3. **Unverified Email Bypass**: Authenticated token with `email_verified: false` attempts write on `/users/uidA/incomes/inc1`.
4. **ID Poisoning / Path Mismatch**: Create `/users/uidA/incomes/inc1` with `id: "other-id"` or 500-char invalid doc ID (`"../../bad"`).
5. **Shadow / Ghost Field Injection**: Create `IncomeEntry` with extra field `isAdmin: true` or `role: "owner"`.
6. **Negative / Zero Income Injection**: Create or update `IncomeEntry` with `amount: -50000` or `amount: 0`.
7. **Timestamp Forgery**: Create `PriorityExpense` with client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Immutable Field Tampering on Update**: Update `IncomeEntry` changing `ownerId` or `createdAt`.
9. **Due Date Format Injection**: Create `PriorityExpense` with `dueDate: "besok pagi"` instead of `YYYY-MM-DD`.
10. **Javascript/XSS URL Injection in Calendar Link**: Update `PriorityExpense` with `calendarHtmlLink: "javascript:alert(1)"`.
11. **Unbounded Array / Resource Exhaustion**: Create `AnalysisRecord` with `items` length `> 100` or `tips` length `> 3` or `noteText` `> 4000` chars.
12. **Chat Impersonation / Empty Prompt**: Create `ChatMessage` with `role: "system"` or `text: ""` or missing `ownerId`.
