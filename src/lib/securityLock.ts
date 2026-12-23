import type { AuditActionType } from './types';

const PIN_STORAGE_KEY = 'snap_v2_security_pins_v1';
const PIN_MIN_LENGTH = 4;
const PIN_MAX_LENGTH = 8;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export interface WorkspacePinRecord {
  workspaceKey: string;
  saltHex: string;
  hashHex: string;
  idleMinutes: 0 | 5 | 15 | 30;
  failedAttempts: number;
  lockedUntilMs: number;
  updatedAt: string;
}

export function validatePinFormat(pin: string): string | null {
  const cleaned = pin.trim();
  if (!/^\d{4,8}$/.test(cleaned)) {
    return `Security PIN must be ${PIN_MIN_LENGTH} to ${PIN_MAX_LENGTH} digits (numbers only).`;
  }
  return null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export async function derivePinHashHex(pin: string, saltHex: string): Promise<string> {
  const normalized = `${saltHex}:${pin.trim()}`;
  const encoded = new TextEncoder().encode(normalized);

  if (globalThis.crypto?.subtle) {
    try {
      const keyMaterial = await globalThis.crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(pin.trim()),
        { name: 'PBKDF2' },
        false,
        ['deriveBits'],
      );
      const bits = await globalThis.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: new TextEncoder().encode(saltHex),
          iterations: 60_000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256,
      );
      return bytesToHex(new Uint8Array(bits));
    } catch {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      return bytesToHex(new Uint8Array(digest));
    }
  }

  // Fallback only in environments lacking WebCrypto subtle
  let acc = 2166136261;
  for (let i = 0; i < encoded.length; i++) {
    acc ^= encoded[i];
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16).padStart(8, '0');
}

export async function createWorkspacePinRecord(
  workspaceKey: string,
  pin: string,
  idleMinutes: 0 | 5 | 15 | 30 = 15,
): Promise<WorkspacePinRecord> {
  const err = validatePinFormat(pin);
  if (err) throw new Error(err);
  const saltHex = generateSaltHex(16);
  const hashHex = await derivePinHashHex(pin, saltHex);
  return {
    workspaceKey,
    saltHex,
    hashHex,
    idleMinutes,
    failedAttempts: 0,
    lockedUntilMs: 0,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyWorkspacePinRecord(
  record: WorkspacePinRecord,
  candidatePin: string,
  nowMs = Date.now(),
): Promise<{
  ok: boolean;
  reason?: string;
  retryAfterSeconds?: number;
  updatedRecord: WorkspacePinRecord;
}> {
  if (record.lockedUntilMs > nowMs) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.lockedUntilMs - nowMs) / 1000));
    return {
      ok: false,
      reason: `Too many incorrect PIN attempts. Try again in ${retryAfterSeconds}s.`,
      retryAfterSeconds,
      updatedRecord: record,
    };
  }

  const candidateHash = await derivePinHashHex(candidatePin.trim(), record.saltHex);
  if (constantTimeEqual(candidateHash, record.hashHex)) {
    return {
      ok: true,
      updatedRecord: {
        ...record,
        failedAttempts: 0,
        lockedUntilMs: 0,
      },
    };
  }

  const nextAttempts = (record.failedAttempts || 0) + 1;
  const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
  const lockedUntilMs = shouldLock ? nowMs + LOCKOUT_DURATION_MS : 0;
  return {
    ok: false,
    reason: shouldLock
      ? `Too many incorrect PIN attempts. Locked for ${LOCKOUT_DURATION_MS / 1000}s.`
      : `Incorrect PIN (${MAX_FAILED_ATTEMPTS - nextAttempts} attempts left before 30s lock).`,
    retryAfterSeconds: shouldLock ? LOCKOUT_DURATION_MS / 1000 : undefined,
    updatedRecord: {
      ...record,
      failedAttempts: shouldLock ? 0 : nextAttempts,
      lockedUntilMs,
    },
  };
}

function readPinStore(): Record<string, WorkspacePinRecord> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, WorkspacePinRecord>;
  } catch {
    return {};
  }
}

function writePinStore(store: Record<string, WorkspacePinRecord>) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(store));
}

export function loadWorkspacePinRecord(workspaceKey: string): WorkspacePinRecord | null {
  const store = readPinStore();
  return store[workspaceKey] ?? null;
}

export function saveWorkspacePinRecord(record: WorkspacePinRecord): void {
  const store = readPinStore();
  store[record.workspaceKey] = record;
  writePinStore(store);
}

export function removeWorkspacePinRecord(workspaceKey: string): void {
  const store = readPinStore();
  delete store[workspaceKey];
  writePinStore(store);
}

export function getAuditActionLabel(action: AuditActionType): string {
  switch (action) {
    case 'bill_confirmed':
      return 'Bill Confirmed & Stock Updated';
    case 'bill_submitted':
      return 'Bill Submitted for Approval';
    case 'bill_approved':
      return 'Admin Approved Bill';
    case 'bill_rejected':
      return 'Admin Rejected Bill';
    case 'payment_recorded':
      return 'Payment / Credit Note Recorded';
    case 'payment_reset':
      return 'Payment Entries Reset';
    case 'inventory_deleted':
      return 'Inventory SKU Deleted';
    case 'policy_updated':
      return 'Company Policy Updated';
    case 'invite_rotated':
      return 'Invite Code Rotated';
    case 'staff_changed':
      return 'Staff / Role Updated';
    case 'security_pin_changed':
      return 'Security PIN Updated';
    default:
      return 'Activity Logged';
  }
}
