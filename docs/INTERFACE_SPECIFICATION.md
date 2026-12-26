# Interface Specification — SnapLedger

This document specifies all external and internal interfaces in SnapLedger: HTTP REST APIs, UI Navigation & Adaptive Viewport Contracts, Cloud Firestore Paths & Schemas, Local Storage Keys, and Data Interchange / Export Formats.

---

## 1. HTTP REST API Contract (`server.ts`)

All API endpoints are served on the unified Express origin (`http://localhost:3000` in dev; `https://snapledger651-476616720929.asia-south1.run.app` in production) with JSON request/response bodies (`limit: '15mb'`) and security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`).

### 1.1 `GET /api/health`
Lightweight health-check endpoint for Cloud Run readiness probes.
- **Auth**: None
- **Response `200 OK`**:
  ```json
  { "ok": true, "geminiConfigured": true }
  ```

### 1.2 `GET /api/session-token`
Issues an ephemeral HMAC-SHA256 Bearer token bound to the caller's `User-Agent` hash (`15 min` TTL).
- **Guards**: `isSameOriginBrowserRequest` (`sec-fetch-site` and `origin` host check); rate limit `60 req / 60s` per IP.
- **Response `200 OK`** (`Cache-Control: no-store`):
  ```json
  { "ok": true, "token": "<base64urlPayload>.<base64urlHmac>", "expiresAt": 1766700000000 }
  ```
- **Error Codes**: `403` (cross-origin), `429` (rate limit).

### 1.3 `POST /api/extract-bill`
Extracts, translates, and structures line items and tax metadata from a bill image or PDF using Gemini (`store: false`).
- **Headers**:
  - `Content-Type: application/json`
  - `Authorization: Bearer <token>` (from `/api/session-token`)
- **Guards**: Same-origin check, valid non-expired `User-Agent`-bound Bearer token, rate limit `40 req / 60s` per IP & `20 req / 60s` per session `jti`.
- **Request Schema (`ExtractBillRequestSchema`)**:
  - `imageBase64` (`string`, `16..16,000,000` chars)
  - `imageMime` (`enum`: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `application/pdf`; default `image/jpeg`)
  - `billDateHint?` (`string`, max `24`)
  - `targetLanguage` (one of 10 supported languages; unknown values normalize to `'English'`)
  - `qrHint?` (`{ irn?, supplierGstin?, buyerGstin?, docNumber?, docDate?, totalValue?, mainHsnCode? } | null`)
  - `ragHints?` (`{ inventoryHints: <=30 items, vendorRuleHints: <=15 items }`)
- **Response `200 OK`**:
  ```json
  {
    "ok": true,
    "data": {
      "vendor_name": "string | null",
      "supplier_gstin": "string | null",
      "buyer_gstin": "string | null",
      "place_of_supply": "string | null",
      "bill_number": "string | null",
      "bill_date": "YYYY-MM-DD | null",
      "bill_type": "Tax Invoice | Bill of Supply | Quotation / Cash Memo | null",
      "expense_category": "string | null",
      "po_number": "string | null",
      "irn": "string | null",
      "reverse_charge": "boolean | null",
      "detected_language": "string | null",
      "line_items": [
        {
          "item_name": "string",
          "original_item_name": "string | null",
          "hsn_code": "string | null",
          "quantity": "number",
          "pack_multiplier": "number | null",
          "unit": "string | null",
          "rate": "number",
          "discount": "number",
          "discount_type": "amount | percent | null",
          "tax_mode": "exclusive | inclusive | null",
          "gst_percent": "number | null",
          "cgst_percent": "number | null",
          "sgst_percent": "number | null",
          "igst_percent": "number | null",
          "line_total": "number",
          "confidence": "number (0..1)"
        }
      ],
      "subtotal": "number | null",
      "total_gst": "number | null",
      "freight_charges": "number | null",
      "additional_discount": "number | null",
      "round_off": "number | null",
      "tds_percent": "number | null",
      "tcs_amount": "number | null",
      "advance_paid": "number | null",
      "grand_total": "number | null",
      "extraction_notes": "string"
    }
  }
  ```
- **Error Codes**: `400` (Zod validation), `401` (missing/expired/invalid Bearer token), `403` (cross-origin or upstream `PERMISSION_DENIED`), `429` (rate limit / upstream quota), `502` (empty AI response), `503` (`GEMINI_API_KEY` not configured), `500` (upstream failure).

### 1.4 `POST /api/ask-ledger`
Answers natural-language questions strictly from client-retrieved deterministic KPIs and matched records (`store: false`).
- **Headers**: `Content-Type: application/json`, `Authorization: Bearer <token>`
- **Guards**: Same-origin + Bearer HMAC token + rate limit (`60/min` IP, `30/min` session).
- **Request Schema (`AskLedgerRequestSchema`)**:
  - `question` (`string`, `2..500` chars)
  - `language` (10-language allowlist, default `'English'`)
  - `summary` (pre-computed KPIs: `accountType`, `gstScheme`, `totalBills`, `totalPayable`, `totalPaid`, `totalDue`, `overdueCount`, `overdueAmount`, `dueSoonCount`, `dueSoonAmount`, `totalGstPaid`, `totalTdsDeducted`, `msmeUnpaidCount`, `pendingApprovalCount`, `totalSkus`, `totalStockUnits`, `totalWacValuation`, `lowStockCount`, `lowStockNames<=15`, `topVendorsDue<=10`, `topCategories<=8`)
  - `matchedBills` (max `15` summarized bills)
  - `matchedInventory` (max `25` summarized inventory items)
- **Response `200 OK`**:
  ```json
  {
    "ok": true,
    "data": {
      "answer": "string",
      "citedInvoices": ["string"],
      "citedItems": ["string"]
    }
  }
  ```

---

## 2. Client UI Views & Adaptive Viewport Interface

### 2.1 View State Machine (`AppView`)
| View ID | Purpose | Access |
| :--- | :--- | :--- |
| `scan` | Bill photo/PDF capture, QR scan, sample loader | All authenticated/active users |
| `review` | Deterministic guardrail review & line editing | All active users |
| `confirmation` | Digital Invoice & stock commit receipt | After confirm/submit |
| `inventory` | SKU stock counts, WAC, 2x WhatsApp reorder, CSV | All active users |
| `manual` | Non-camera manual bill entry | All active users |
| `history` | Aging, Party Khata, Payments, Bank CSV Recon, Credit Notes, Ask My Ledger | All active users |
| `team` | Company settings, Pending Approvals, Staff Roster, PIN & Audit (or Profile in Individual) | All active users (Admin actions gated) |
| `help` | Searchable App Guide, Govt Rules, Math & Security Specs | All active users |

### 2.2 Adaptive Breakpoints (`src/lib/displayMode.ts`)
- **`mobile-bottom`**: Viewport width `< 640px` OR (`coarse pointer` and height `< 520px`). Renders 5-slot bottom bar (`scan`, `inventory`, `manual`, `history`, `more`) + `MobileMoreSheet`.
- **`tablet-rail`**: Width `640..1023px` OR (`coarse pointer` and width `<= 1280px`). Renders 6-route vertical `TabletNavRail`.
- **`desktop-top`**: Width `>= 1024px` (non-touch) or manual `desktop` override. Renders `TopBar`.
- **Supported `TargetLanguage` Values**: `English`, `Hindi`, `Tamil`, `Telugu`, `Kannada`, `Marathi`, `Gujarati`, `Bengali`, `Malayalam`, `Punjabi`.

---

## 3. Cloud Firestore Schema Interface (`firebase-blueprint.json`)

All Cloud Firestore collections use the named database ID from `firebase-applet-config.json`. Document IDs must match `^[a-zA-Z0-9_\-]+$` (length `<= 128`), and timestamps (`createdAt`, `updatedAt`) must equal `request.time`.

| Collection Path | Schema Entity | Access Rule Summary |
| :--- | :--- | :--- |
| `/users/{userId}/memberships/{companyId}` | `UserMembershipLink` | Owner read; Company Admin or self-create via invite |
| `/users/{userId}/personalProfiles/{profileId}` | `PersonalProfile` | Owner (`userId == auth.uid`) only |
| `/users/{userId}/personalInventory/{itemId}` | `PersonalInventoryItem` | Owner only |
| `/users/{userId}/personalInvoices/{invoiceId}` | `PersonalInvoice` | Owner only; confirmed totals immutable |
| `/users/{userId}/personalInvoices/{invoiceId}/lineItems/{lineItemId}` | `PersonalLineItem` | Owner only |
| `/users/{userId}/personalAuditLogs/{logId}` | `AuditLogEntry` | Owner read & create; append-only |
| `/inviteCodes/{inviteCode}` | `InviteCode` | `get` only (no `list`) for verified users |
| `/companies/{companyId}` | `Company` | Active member read; Admin update (founder immutable) |
| `/companies/{companyId}/members/{memberUid}` | `CompanyMember` | Active member read; Admin role/status manage; founder protected |
| `/companies/{companyId}/staffRoster/{staffCode}` | `StaffRosterSlot` | Admin CRUD; joining user can claim active slot once |
| `/companies/{companyId}/inventory/{itemId}` | `InventoryItem` | Active member read; Admin write (Employee write only if `requireEmployeeApproval == false`); Admin delete only |
| `/companies/{companyId}/invoices/{invoiceId}` | `ScannedInvoice` | Active member read; Admin approve/reject; Confirmed amounts immutable |
| `/companies/{companyId}/invoices/{invoiceId}/lineItems/{lineItemId}` | `ParsedLineItem` | Follows parent invoice rules |
| `/companies/{companyId}/vendorRules/{ruleId}` | `VendorRule` | Active member read/write |
| `/companies/{companyId}/auditLogs/{logId}` | `AuditLogEntry` | Admin read; active member create; update/delete denied |

---

## 4. Browser `localStorage` Namespace Interface

| Key | Scope | Contents |
| :--- | :--- | :--- |
| `snap_v2_auth_session` | Global | Active local/cloud session descriptor |
| `snap_v2_theme` | Global | `'light' \| 'dark'` |
| `snap_v2_security_pins_v1` | Per-workspace map | Salted PBKDF2-SHA256 PIN hashes, timeout minutes, lockout state |
| `snap_v2_local_companies`, `snap_v2_local_members`, `snap_v2_inventory`, `snap_v2_invoices`, `snap_v2_line_items`, `snap_v2_vendor_rules`, `snap_v2_business_profile`, `snap_v2_audit_logs` | Local Company Demo | Company workspace datasets |
| `snap_v2_indiv_profiles`, `snap_v2_indiv_inventory`, `snap_v2_indiv_invoices`, `snap_v2_indiv_lines`, `snap_v2_indiv_audit_logs` | Local Individual | Solo Shop datasets |

---

## 5. External Data Interchange, URI & Export Interfaces

1. **Digital Invoice JSON (`snap-to-stock/digital-invoice/v2.1`)**:
   - Top-level keys: `schemaVersion`, `invoiceId`, `documentType`, `expenseCategory`, `poNumber`, `source`, `status`, `workflow`, `language`, `parties`, `metadata`, `financialSummary`, `ledgerLines`, `extractionNotes`.
2. **GST e-Invoice QR Formats (`parseGstQrPayload`)**:
   - **Plain JSON**: `{ SellerGstin, BuyerGstin, DocNo, DocDt, TotInvVal, Irn, MainHsnCode, ItemCnt }` (supports `DD/MM/YYYY` normalization to `YYYY-MM-DD`).
   - **Signed JWT (`header.payload.signature`)**: Base64url-decoded `payload.data` JSON string parsed into the same fields.
3. **Bank / UPI Statement CSV Input (`parseBankStatementCsv`)**:
   - Required column patterns: Date (`Date`/`Txn Date`), Narration/Description (`Narration`/`Particulars`/`Remarks`), and Debit (`Debit`/`Withdrawal`/`Dr`) or signed `Amount`. Optional `UTR` / `Ref` column.
4. **Formula-Safe CSV Exports (`csvCell` escaped)**:
   - **Inventory CSV**: `Item Name, HSN, Current Qty, Unit, Weighted Avg Cost (INR), Last Rate (INR), Total Valuation (INR), GST %, Low Stock Threshold`
   - **Purchase Register / Individual CSV / GSTR-2B CSV**: Tax splits, supplier GSTIN, IRN, net payable, and payment balances.
   - **Audit Log CSV**: `Timestamp, Actor, Role, Action, Target ID, Summary`
5. **UPI Payment Deep-Link (`buildUpiPaymentUri`)**:
   - `upi://pay?pa=<vendorUpiId>&pn=<vendorName>&am=<amount>&cu=INR&tn=<invoiceNote>` (validates `@` handle and positive amount `> 0`).
