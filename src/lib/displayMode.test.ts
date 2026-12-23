import assert from 'node:assert/strict';
import test from 'node:test';
import { detectDisplayProfile, formatDisplayProfileSummary } from './displayMode.ts';

test('detectDisplayProfile recognizes mobile portrait and compact landscape touch phones', () => {
  const portraitPhone = detectDisplayProfile({
    width: 390,
    height: 844,
    hasCoarsePointer: true,
    maxTouchPoints: 5,
  });
  assert.equal(portraitPhone.formFactor, 'mobile');
  assert.equal(portraitPhone.orientation, 'portrait');
  assert.equal(portraitPhone.navShell, 'mobile-bottom');

  const landscapePhone = detectDisplayProfile({
    width: 844,
    height: 390,
    hasCoarsePointer: true,
    maxTouchPoints: 5,
  });
  assert.equal(landscapePhone.formFactor, 'mobile');
  assert.equal(landscapePhone.orientation, 'landscape');
  assert.equal(landscapePhone.navShell, 'mobile-bottom');
});

test('detectDisplayProfile recognizes portrait & landscape tablets including touch counters up to 1280px', () => {
  const portraitTablet = detectDisplayProfile({
    width: 768,
    height: 1024,
    hasCoarsePointer: true,
    maxTouchPoints: 5,
  });
  assert.equal(portraitTablet.formFactor, 'tablet');
  assert.equal(portraitTablet.navShell, 'tablet-rail');

  const landscapeTouchTablet = detectDisplayProfile({
    width: 1180,
    height: 820,
    hasCoarsePointer: true,
    maxTouchPoints: 5,
  });
  assert.equal(landscapeTouchTablet.formFactor, 'tablet');
  assert.equal(landscapeTouchTablet.navShell, 'tablet-rail');

  const fineNarrowWindow = detectDisplayProfile({
    width: 820,
    height: 900,
    hasCoarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(fineNarrowWindow.formFactor, 'tablet');
  assert.equal(fineNarrowWindow.navShell, 'tablet-rail');
});

test('detectDisplayProfile recognizes desktop and honors explicit user layout override', () => {
  const desktop = detectDisplayProfile({
    width: 1440,
    height: 900,
    hasCoarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(desktop.formFactor, 'desktop');
  assert.equal(desktop.navShell, 'desktop-top');

  const overridden = detectDisplayProfile({
    width: 1440,
    height: 900,
    hasCoarsePointer: false,
    maxTouchPoints: 0,
    override: 'tablet',
  });
  assert.equal(overridden.detectedFormFactor, 'desktop');
  assert.equal(overridden.formFactor, 'tablet');
  assert.equal(overridden.navShell, 'tablet-rail');
  assert.equal(formatDisplayProfileSummary(desktop), 'Desktop · Landscape · Pointer');
});
