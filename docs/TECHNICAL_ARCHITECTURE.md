# Technical Architecture Outline — SnapLedger

## 1. System Context & High-Level Topology

SnapLedger uses a **single-origin unified server + offline-capable PWA SPA** architecture paired with **dual persistence** (`localStorage` for offline/local workspaces and **Firebase Auth + Cloud Firestore** for multi-device/multi-role cloud sync).

```text
+-------------------------------------------------------------------+
|                     Client Browser / Installed PWA                 |
|  React 19 + TypeScript + Tailwind v4 + Workbox SW + jsQR + WebCrypto|
|                                                                   |
|  +-----------------------+    +--------------------------------+  |
|  | App.tsx & 19 Views    |    | Deterministic Domain Modules   |  |
|  | Capture/Review/History|--->| guardrails.ts | phase2.ts      |  |
|  | Inventory/Team/Help   |    | rag.ts | securityLock.ts       |  |
|  +-----------+-----------+    +---------------+----------------+  |
|              |                                |                   |
|              v                                v                   |
|  +-----------------------+    +--------------------------------+  |
|  | Local Storage Engine  |    | Firebase Web SDK (firebase.ts) |  |
|  | snap_v2_* (Company)   |    | Google Auth + Firestore Client |  |
|  | snap_v2_indiv_*       |    +---------------+----------------+  |
|  +-----------------------+                    |                   |
+--------------|--------------------------------|-------------------+
               | HTTPS (Same-Origin /api/*)     | HTTPS (Firebase SDK)
               v                                v
+------------------------------+   +--------------------------------+
| Unified Node 22 + Express 4  |   | Google Firebase Platform       |
| server.ts (0.0.0.0:$PORT)    |   | - Firebase Auth (Verified)     |
| - /api/health                |   | - Cloud Firestore (Enterprise) |
| - /api/session-token (HMAC)  |   | - firestore.rules (RBAC)       |
| - /api/extract-bill (Zod)    |   +--------------------------------+
| - /api/ask-ledger (Zod)      |
| - Static dist/ OR Vite dev   |
+--------------+---------------+
               | HTTPS (@google/genai, store: false)
               v
+------------------------------+
| Gemini Multimodal API        |
| (Server-side GEMINI_API_KEY) |
+------------------------------+
```

---

## 2. Backend Architecture (`server.ts` & `src/lib/apiSecurity.ts`)

1. **Unified Runtime Model**:
   - **Development (`npm run dev`)**: `tsx server.ts` mounts Vite (`createViteServer` imported dynamically only when `NODE_ENV !== 'production'`) as Express middleware.
   - **Production (`npm start` → `node server.ts`)**: Node.js 22.18+ executes TypeScript natively via ESM `.ts` imports, skips Vite completely, serves prebuilt `dist/` assets via `express.static`, and handles SPA fallback (`*` → `dist/index.html`).
2. **Startup & Cloud Run Lifecycle**:
   - Binds `0.0.0.0:${PORT || 3000}` in `< 1s`.
   - Lazy-initializes `GoogleGenAI` via `getAiClient()` on first AI request rather than during boot.
   - Registers `SIGTERM` and `SIGINT` handlers for graceful HTTP server drain (2s fallback exit).
3. **API Proxy Security Pipeline**:
   - `app.set('trust proxy', 1)` for accurate proxied client IPs behind Cloud Run load balancers.
   - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`).
   - Ephemeral HMAC-SHA256 Bearer session tokens (`/api/session-token`, 15 min TTL) bound to `User-Agent` SHA-256 prefix and validated via `crypto.timingSafeEqual`.
   - Sliding-window rate limiting per IP and per session token (`jti`) across session, extract, and ledger Q&A routes.
   - Strict `zod` payload validation (12 MB / 16M-char base64 cap, MIME allowlist, language allowlist, bounded RAG hint arrays).

---

## 3. Frontend Architecture (`src/`)

### 3.1 Component & State Orchestration
- **`src/App.tsx`**: Central workspace state machine managing:
  - Session lifecycle (`AuthSession`), Cloud Firestore live listeners (`onSnapshot`), and Local/Cloud persistence routing (`store.ts`).
  - Workspace PIN lock state (`securityLock.ts`), idle auto-lock timer (`5/15/30 min`), and Lock Now modal trigger.
  - Adaptive navigation stack (`navigation.ts`) and display mode (`useDisplayProfile.ts` + `displayMode.ts`).
- **19 UI Modules (`src/components/`)**:
  - `AuthGateView`, `CaptureView`, `ReviewView`, `ConfirmationView`, `DigitalInvoicePanel`, `InventoryView`, `HistoryView`, `ManualEntryView`, `TeamWorkflowView`, `HelpView`, `AskLedgerPanel`, `SecurityPinModal`, `IndividualTourModal`, `TopBar`, `TabletNavRail`, `MobileMoreSheet`, `OfflineIndicator`, `PWAInstallButton`, `ErrorBoundary`.

### 3.2 Pure Deterministic Domain Layer (`src/lib/`)
| Module | Responsibility |
| :--- | :--- |
| `guardrails.ts` | Arithmetic line totals (`inclusive`/`exclusive`), GST 2.0 date-aware slabs, Mod-36 GSTIN validation, intra/inter split, Composition rules, Rule 46 HSN, TDS/TCS/Sec 170 round-off, WAC calculation, price variance, Khata aggregation, formula-safe CSV exports, Digital Invoice `v2.1` builder |
| `phase2.ts` | Bank/UPI CSV parser, deterministic debit-to-bill match scoring (`Exact` / `Suggested` / `Unmatched`), sample CSV builder, cashflow aging (`43B(h)` & `16(2)`), spend insights, credit note notes |
| `rag.ts` | Client-side Vendor Memory retrieval (`<=30` SKUs, `<=15` vendor rules) and Ask My Ledger deterministic KPI + record retrieval (`<=15` bills, `<=25` SKUs) |
| `qr-scanner.ts` | Canvas downscaling (`<=1600px`) + `jsQR` decoding -> `parseGstQrPayload` |
| `securityLock.ts` | WebCrypto salted PBKDF2-SHA256 (`60,000` iterations) PIN hashing/verification + 30s lockout + audit labels |
| `apiSession.ts` | In-memory-only Bearer token cache with auto-refresh on `401` |
| `apiSecurity.ts` | Pure server Zod schemas, HMAC token signing/verification, same-origin checks, rate limiter, upstream error sanitizer |
| `displayMode.ts` & `navigation.ts` | Phone / Tablet / Desktop layout selection & bounded view-history stack (`<=15`) |
| `store.ts` | Isolated Local (`snap_v2_*` / `snap_v2_indiv_*`) & Cloud Firestore CRUD + atomic `writeBatch` transactions |

---

## 4. End-to-End Bill Processing Data Flow

```text
[1. Capture] Camera/File + optional jsQR e-Invoice QR decode
      |
      v
[2. Local RAG] rag.ts selects top 30 SKUs + top 15 Vendor Rules (sanitized)
      |
      v
[3. AI Proxy] POST /api/extract-bill (Bearer HMAC token + Zod validation)
      |       -> Gemini Multimodal (@google/genai, store: false)
      v
[4. Deterministic Guardrails] guardrails.ts computes totals, GST 2.0 slabs,
      |       GSTIN Mod-36, price variance, duplicate bill/SKU, mathMismatch
      v
[5. Review Gate] Blocked if |computedTotal - grandTotal| > ₹2.00
      |
      v
[6. Atomic Commit] store.ts updates Invoice, Inventory WAC, Vendor Rules, Audit Log
```

---

## 5. Persistence & Bundling Strategy

- **Local Mode**: Completely partitioned keys (`snap_v2_indiv_*` vs `snap_v2_*`) prevent Solo Shop and Company Demo data collisions.
- **Cloud Mode (Firestore Enterprise)**:
  - Explicit named database ID loaded from `firebase-applet-config.json` (`getFirestore(app, firebaseConfig.firestoreDatabaseId)`).
  - Multi-collection writes (Company creation, Staff Roster join claim, Invoice confirmation + Inventory WAC + Vendor Rules + Audit Log) execute via `writeBatch` for atomicity.
- **Build & PWA (`vite.config.ts`)**:
  - Production chunks split vendor bundles (`firebase`, `motion`, `icons`) for efficient caching.
  - Workbox `generateSW` precaches static shell assets while explicitly excluding `/api/*` via `navigateFallbackDenylist: [/^\/api\//]`.
