import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorkspacePinRecord,
  getAuditActionLabel,
  validatePinFormat,
  verifyWorkspacePinRecord,
} from './securityLock';

test('validatePinFormat enforces 4-8 numeric digits only', () => {
  assert.ok(validatePinFormat('123'));
  assert.ok(validatePinFormat('12ab'));
  assert.ok(validatePinFormat('123456789'));
  assert.equal(validatePinFormat('1234'), null);
  assert.equal(validatePinFormat('482910'), null);
});

test('createWorkspacePinRecord hashes with random salt and never stores plaintext PIN', async () => {
  const record = await createWorkspacePinRecord('comp_test_1', '4829', 15);
  assert.equal(record.workspaceKey, 'comp_test_1');
  assert.equal(record.hashHex.includes('4829'), false);
  assert.equal(record.saltHex.length, 32);
  assert.equal(record.hashHex.length >= 8, true);

  const good = await verifyWorkspacePinRecord(record, '4829', 1000);
  assert.equal(good.ok, true);
  assert.equal(good.updatedRecord.failedAttempts, 0);
});

test('verifyWorkspacePinRecord enforces 30s lockout after 5 wrong attempts and resets after expiry', async () => {
  let rec = await createWorkspacePinRecord('comp_test_2', '9051', 5);
  for (let i = 1; i <= 4; i++) {
    const res = await verifyWorkspacePinRecord(rec, '0000', 10_000 + i);
    assert.equal(res.ok, false);
    assert.equal(res.updatedRecord.failedAttempts, i);
    assert.equal(res.updatedRecord.lockedUntilMs, 0);
    rec = res.updatedRecord;
  }

  const fifth = await verifyWorkspacePinRecord(rec, '0000', 10_005);
  assert.equal(fifth.ok, false);
  assert.equal(fifth.retryAfterSeconds, 30);
  assert.equal(fifth.updatedRecord.lockedUntilMs, 40_005);
  rec = fifth.updatedRecord;

  // Even the correct PIN is blocked while inside the lockout window
  const duringLock = await verifyWorkspacePinRecord(rec, '9051', 25_000);
  assert.equal(duringLock.ok, false);
  assert.ok((duringLock.retryAfterSeconds ?? 0) > 0);

  // Succeeds once lockout window passes
  const afterLock = await verifyWorkspacePinRecord(rec, '9051', 45_000);
  assert.equal(afterLock.ok, true);
});

test('getAuditActionLabel returns readable security event descriptions', () => {
  assert.equal(getAuditActionLabel('invite_rotated'), 'Invite Code Rotated');
  assert.equal(getAuditActionLabel('inventory_deleted'), 'Inventory SKU Deleted');
  assert.equal(getAuditActionLabel('security_pin_changed'), 'Security PIN Updated');
});
