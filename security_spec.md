# Security Specification — Snap-to-Stock v2 (B2B Multi-Role)

## 1. Data Invariants
1. All company records (`inventory`, `invoices`, `lineItems`, `vendorRules`, `members`) are isolated under `/companies/{companyId}/...` and accessible only to `request.auth != null`, `request.auth.token.email_verified == true`, with an active membership doc at `/companies/{companyId}/members/$(request.auth.uid)`.
2. Role-Based Access Control (RBAC):
   - Initial `admin` membership is allowed ONLY when creating a new company where `adminUid == request.auth.uid`.
   - Joining an existing company via `/inviteCodes/{inviteCode}` permits `role: "employee"` ONLY (cannot self-escalate to `"admin"`).
   - Listing `/companies` and `/inviteCodes` is strictly denied to block enumeration.
3. Terminal state & approval workflow:
   - Employees under `requireEmployeeApproval == true` can only submit `Pending Review` / `Pending Approval` bills and cannot mutate inventory directly.
   - Only an active Company `admin` can transition a pending bill to `Approved` / `Confirmed` or `Rejected`, or delete SKUs.
   - Confirmed invoices are immutable except for `paymentStatus` toggles by an active `admin`.
4. All `createdAt`/`updatedAt` timestamps must equal `request.time`; `createdAt` and parent IDs are immutable.
5. Document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, strings carry explicit `.size()` caps, and numbers carry valid bounds.
6. Append-only `auditLogs` / `personalAuditLogs` allow `create` only (`update`/`delete` denied) and company audit logs are readable only by active Company Admins.
7. When `requireStaffCodeToJoin == true`, joining via an invite code requires claiming an active, unclaimed Admin-created `staffRoster` slot in the same batch.

## 2. Adversarial Payloads Blocked (`PERMISSION_DENIED`)
1. Unauthenticated read/write (`request.auth == null`).
2. Unverified email write (`email_verified == false`).
3. Cross-company read/list by a user without an active membership doc.
4. Employee self-escalating `role: "admin"` when joining via an invite code, or joining without an Admin-issued `staffCode` when `requireStaffCodeToJoin == true`.
5. Employee directly approving their own pending invoice (`Pending Approval` -> `Approved`) or directly deleting inventory.
6. Employee mutating inventory directly when `requireEmployeeApproval == true`.
7. Listing `/inviteCodes` or `/companies` to scrape invite codes or tenant names.
8. Updating a `Confirmed` invoice's `computedTotal` or reverting `status`.
9. Injecting ghost fields (`isSuperAdmin: true`) or oversized strings (`> 160` / `> 300`).
10. Client-forged `createdAt` / `updatedAt` timestamps != `request.time`.
11. Disabled member attempting any read/write.
12. Orphaned line items without an existing or batched parent invoice.
13. Modifying or deleting an `auditLogs` entry, or an employee reading company `auditLogs`.
14. Secondary admin demoting, disabling, or deleting the company founder (`adminUid`).
