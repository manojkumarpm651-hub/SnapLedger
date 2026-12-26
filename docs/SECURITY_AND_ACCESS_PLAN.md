# Security & Access Plan — SnapLedger

## 1. Security Objectives & Threat Model

SnapLedger processes sensitive supplier bills, GSTINs, bank CSV statements, and multi-staff inventory records. The security architecture addresses seven primary threat vectors:
1. **API Key & Quota Theft**: Exposing `GEMINI_API_KEY` in client bundles or allowing third-party scripts to abuse `/api/*` AI endpoints.
2. **Cross-Tenant Data Exposure**: One company or individual user reading/mutating another tenant's Firestore documents.
3. **Employee Privilege Escalation**: An employee elevating themselves to `admin`, approving their own bills, deleting stock, or demoting the founder.
4. **Unauthorized Onboarding via Leaked Invite Codes**: External users joining a company after an invite code is forwarded.
5. **Shared-Device Tampering**: Counter staff modifying stock or settings on an unattended logged-in shop tablet.
6. **Audit Tampering & Repudiation**: Editing or deleting financial/approval history after an action occurs.
7. **Spreadsheet Formula Injection & Ghost GST**: Malicious CSV payloads (`=CMD|...`) executing on accountant machines, or hallucinated tax corrupting ITC.

---

## 2. 4-Tier Defense-in-Depth Model

| Tier | Scope | Mechanism | Enforcement Layer |
| :--- | :--- | :--- | :--- |
| **Tier 1** | Local & Shared Device | Isolated `localStorage` namespaces + Salted PBKDF2-SHA256 (`60k` iterations) Workspace PIN + Idle Auto-Lock (`5/15/30 min`) + 30s lockout after 5 failures | Client (`store.ts`, `securityLock.ts`) |
| **Tier 2** | Personal Cloud | Google Sign-In (`email_verified == true`) + strict `request.auth.uid == userId` owner isolation | Firebase Auth + `firestore.rules` |
| **Tier 3** | Multi-Role B2B Company | RBAC (`admin` vs `employee`), blocked collection listing on `/companies` & `/inviteCodes`, Strict Staff Code Join Lock, founder protection, append-only `auditLogs` | `firestore.rules` + `firebase-blueprint.json` |
| **Tier 4** | Server Proxy & Exports | Server-side `GEMINI_API_KEY`, same-origin checks, in-memory HMAC-SHA256 Bearer tokens, sliding rate limits, Zod validation, CSV formula escaping | Express (`server.ts`, `apiSecurity.ts`) + `guardrails.ts` |

---

## 3. Role & Access Control Matrix

### 3.1 Firestore & Workspace Permissions

| Resource / Action | Unauthenticated | Individual Owner (`uid`) | Company Employee (`active`) | Company Admin (`active`) | Founding Admin (`adminUid`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `/users/{uid}/personal*` | Deny | Owner Only | Owner Only (own `uid`) | Owner Only (own `uid`) | Owner Only (own `uid`) |
| `list /companies` or `/inviteCodes` | Deny | Deny | Deny | Deny | Deny |
| `get /inviteCodes/{code}` | Deny | Verified Auth Only | Verified Auth Only | Verified Auth Only | Verified Auth Only |
| Create `/companies/{id}` (`admin`) | Deny | Verified Auth (`adminUid == uid`) | Verified Auth (`adminUid == uid`) | Verified Auth (`adminUid == uid`) | Verified Auth (`adminUid == uid`) |
| Join `/companies/{id}` (`employee`) | Deny | Via valid `inviteCode` (+ `staffCode` if locked) | Via valid `inviteCode` | Via valid `inviteCode` | Via valid `inviteCode` |
| Submit `Pending Approval` bill | Deny | N/A | Allow | Allow | Allow |
| Approve/Reject pending bill | Deny | N/A | **Deny** | Allow | Allow |
| Mutate `inventory` directly | Deny | Owner Only | Allow *only* if `requireEmployeeApproval == false` | Allow | Allow |
| Delete `inventory` SKU | Deny | Owner Only | **Deny** | Allow | Allow |
| Update `Confirmed` invoice totals/status | Deny | **Deny** (`paymentStatus` only) | **Deny** | **Deny** (`paymentStatus` only) | **Deny** (`paymentStatus` only) |
| Manage `staffRoster` / Rotate Invite | Deny | N/A | **Deny** | Allow | Allow |
| Demote / Disable `adminUid` founder | Deny | N/A | **Deny** | **Deny** | Protected |
| Read `auditLogs` | Deny | Owner (`personalAuditLogs`) | **Deny** | Allow | Allow |
| Update / Delete `auditLogs` | Deny | **Deny** (Append-Only) | **Deny** | **Deny** | **Deny** |

### 3.2 Server HTTP Endpoint Access Matrix

| Endpoint | Same-Origin Check | Bearer HMAC Token | Rate Limit (per 60s) | Server Secret Used |
| :--- | :---: | :---: | :---: | :--- |
| `GET /api/health` | No | No | Unbounded (lightweight JSON) | Checks `Boolean(GEMINI_API_KEY)` only |
| `GET /api/session-token` | **Yes** | No (issues token) | `60` / IP | `SESSION_SECRET` (or CSPRNG key) |
| `POST /api/extract-bill` | **Yes** | **Yes** (`ua` + `exp` verified) | `40` / IP & `20` / session | `GEMINI_API_KEY` (`store: false`) |
| `POST /api/ask-ledger` | **Yes** | **Yes** (`ua` + `exp` verified) | `60` / IP & `30` / session | `GEMINI_API_KEY` (`store: false`) |

---

## 4. Cryptographic, Key Hygiene & Hosting Controls

1. **Workspace PIN Hashing (`securityLock.ts`)**:
   - Uses WebCrypto `PBKDF2` (`SHA-256`, `60,000` iterations, `16-byte` random salt per PIN). Never stores plaintext PINs.
   - Tracks `failedAttempts` and `lockedUntilMs` (`30s` backoff after 5 consecutive misses).
2. **Server API Session Tokens (`apiSecurity.ts` / `server.ts`)**:
   - Signed with `HMAC-SHA256` over base64url payload `{ jti, ua, exp }` (15-minute TTL).
   - Verified with `crypto.timingSafeEqual`, strict expiry check, and SHA-256 `User-Agent` binding.
   - Stored exclusively in browser JS memory (`src/lib/apiSession.ts`)—never in `localStorage` or `sessionStorage`.
3. **API Key Separation (GCP & GitHub Hygiene)**:
   - **`GEMINI_API_KEY`**: Strictly server-side environment variable / Cloud Run secret (`process.env.GEMINI_API_KEY`). Excluded from client JS and Git via `.env*` in `.gitignore`.
   - **Firebase Web `apiKey` (`firebase-applet-config.json`)**: Public client project identifier required by Firebase JS SDK. Hardened in **Google Cloud Console → Credentials** with API restrictions (`Identity Toolkit`, `Cloud Firestore`, Firebase client APIs only—**Generative Language / Gemini API explicitly excluded**) and Authorized Domains configured in Firebase Auth (`snapledger651-476616720929.asia-south1.run.app`, `snapledger651.ai.studio`).
4. **Export & Input Sanitization**:
   - `csvCell()` prefixes values matching `/^[\t\r ]*[=+\-@]/` with a leading `'` to block Excel/Sheets DDE formula injection.
   - `sanitizeText()` strips control characters and newlines from RAG hints before passing JSON context to prompts.

---

## 5. Operational Access & Incident Response Plan

| Scenario | Immediate Action | Verification |
| :--- | :--- | :--- |
| **Employee leaves company** | Admin sets member status to `Disabled` in **Company → Member Roster** and clicks **Rotate Invite Code**. | Disabled user's next Firestore read/write fails with `PERMISSION_DENIED`; active session is evicted on reload. |
| **Invite code leaked publicly** | Admin toggles **Strict Staff Code Join Lock** ON and rotates the invite code. | Unclaimed outsiders cannot join without an Admin-issued `staffRoster` code. |
| **Suspected `GEMINI_API_KEY` or `SESSION_SECRET` leak** | Rotate key in AI Studio / Cloud Run Secrets and redeploy; restart invalidates old ephemeral session signing keys immediately. | `GET /api/health` returns `geminiConfigured: true`; old Bearer tokens return `401`. |
| **Firestore rule modification** | Run `npx eslint firestore.rules` (`@firebase/eslint-plugin-security-rules`) before deploying rules (`DeployRules`). | Zero ESLint errors/warnings and zero regressions against `security_spec.md` adversarial payloads. |
