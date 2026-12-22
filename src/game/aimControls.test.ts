import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginReleaseDrag,
  isAnyAimActive,
  stepReleaseDrag,
} from './aimControls';

test('ignores tiny jitter under deadzone and emits full delta once threshold is crossed', () => {
  const start = beginReleaseDrag(7, 100, 200);
  const tiny = stepReleaseDrag(start, 7, 101.5, 201.5);
  assert.equal(tiny.dx, 0);
  assert.equal(tiny.dy, 0);
  assert.equal(tiny.next?.moved, false);

  const active = stepReleaseDrag(tiny.next, 7, 105, 194);
  assert.equal(active.next?.moved, true);
  assert.equal(active.dx, 5);
  assert.equal(active.dy, -6);

  const followUp = stepReleaseDrag(active.next, 7, 106, 193);
  assert.equal(followUp.dx, 1);
  assert.equal(followUp.dy, -1);
});

test('ignores moves from non-matching pointer ids', () => {
  const start = beginReleaseDrag(1, 50, 50);
  const ignored = stepReleaseDrag(start, 2, 120, 120);
  assert.equal(ignored.dx, 0);
  assert.equal(ignored.dy, 0);
  assert.equal(ignored.next?.moved, false);
});

test('combines right-mouse and V toggle zoom-aim without clobbering', () => {
  assert.equal(isAnyAimActive({ rightMouseAim: false, vToggleAim: false }), false);
  assert.equal(isAnyAimActive({ rightMouseAim: false, vToggleAim: true }), true);
  assert.equal(isAnyAimActive({ rightMouseAim: true, vToggleAim: false }), true);
  assert.equal(isAnyAimActive({ rightMouseAim: true, vToggleAim: true }), true);
});
