import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCompactViewTitle,
  getMobileBottomBarItems,
  getTabletRailItems,
  popViewHistory,
  pushViewHistory,
  resolveActiveMobileBottomTab,
  resolveActiveNavTab,
  shouldShowCompactBack,
} from './navigation.ts';

test('pushViewHistory records transitions without consecutive duplicates', () => {
  let stack = pushViewHistory(['scan'], 'inventory');
  assert.deepEqual(stack, ['scan', 'inventory']);

  stack = pushViewHistory(stack, 'inventory');
  assert.deepEqual(stack, ['scan', 'inventory']);

  stack = pushViewHistory(stack, 'manual');
  assert.deepEqual(stack, ['scan', 'inventory', 'manual']);
});

test('popViewHistory returns the actual previous screen and falls back safely', () => {
  const firstPop = popViewHistory(['scan', 'inventory', 'manual']);
  assert.equal(firstPop.previousView, 'inventory');
  assert.deepEqual(firstPop.nextStack, ['scan', 'inventory']);

  const rootPop = popViewHistory(['scan']);
  assert.equal(rootPop.previousView, 'scan');
  assert.deepEqual(rootPop.nextStack, ['scan']);
});

test('resolveActiveNavTab and resolveActiveMobileBottomTab map routes accurately', () => {
  assert.equal(resolveActiveNavTab('review'), 'scan');
  assert.equal(resolveActiveNavTab('confirmation'), 'scan');
  assert.equal(resolveActiveNavTab('help'), 'help');

  assert.equal(resolveActiveMobileBottomTab('review'), 'scan');
  assert.equal(resolveActiveMobileBottomTab('manual'), 'manual');
  assert.equal(resolveActiveMobileBottomTab('team'), 'more');
  assert.equal(resolveActiveMobileBottomTab('help'), 'more');
});

test('getMobileBottomBarItems keeps 5 untruncated mobile slots and surfaces admin badge on More', () => {
  const items = getMobileBottomBarItems({
    isIndividual: false,
    isAdmin: true,
    pendingApprovalCount: 3,
    labels: {
      scan: 'Scan',
      inventory: 'Stock',
      manual: 'Manual',
      history: 'Bills',
      more: 'More',
    },
  });
  assert.equal(items.length, 5);
  assert.deepEqual(
    items.map((i) => i.id),
    ['scan', 'inventory', 'manual', 'history', 'more'],
  );
  assert.equal(items[4].badge, 3);
});

test('getTabletRailItems exposes 6 touch rail routes and compact titles/back helper behave cleanly', () => {
  const rail = getTabletRailItems({
    isIndividual: true,
    isAdmin: false,
    pendingApprovalCount: 4,
    labels: {
      scan: 'Scan',
      inventory: 'Stock',
      manual: 'Manual',
      history: 'Bills',
      individual: 'Ledger',
      team: 'Company',
      help: 'Help',
    },
  });
  assert.equal(rail.length, 6);
  assert.equal(rail[4].label, 'Ledger');
  assert.equal(rail[4].badge, undefined);

  assert.equal(shouldShowCompactBack('scan', ['scan']), false);
  assert.equal(shouldShowCompactBack('help', ['scan', 'help']), true);
  assert.equal(
    getCompactViewTitle('team', false, {
      scan: 'Scan Bill',
      inventory: 'Inventory',
      manual: 'Manual',
      history: 'Bills',
      individual: 'My Ledger',
      team: 'Company',
      help: 'Help',
      review: 'Review Bill',
      confirm: 'Saved',
    }),
    'Company',
  );
});
