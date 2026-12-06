import { module, test } from 'qunit';

import {
  easeInOut,
  getScrollDuration,
  getScrollTopForProgress,
  scrollSmoothlyTo,
  stopScrolling,
} from '#utils/scroll.ts';

module('Unit | scroll', function (hooks) {
  let track: HTMLElement;

  hooks.beforeEach(function () {
    track = document.createElement('div');
    track.style.height = `${window.innerHeight * 4}px`;
    document.body.append(track);
  });

  hooks.afterEach(function () {
    track.remove();
  });

  test('a scene is at the start when the top of its track is at the top of the window', function (assert) {
    const top = track.getBoundingClientRect().top + window.scrollY;

    assert.strictEqual(getScrollTopForProgress(track, 0), top);
  });

  test('a scene is at the end when the bottom of its track is at the bottom of the window', function (assert) {
    const top = track.getBoundingClientRect().top + window.scrollY;

    assert.strictEqual(
      getScrollTopForProgress(track, 1),
      top + window.innerHeight * 3,
    );
  });

  test('half way through a scene is half way between the two', function (assert) {
    const top = track.getBoundingClientRect().top + window.scrollY;

    assert.strictEqual(
      getScrollTopForProgress(track, 0.5),
      top + window.innerHeight * 1.5,
    );
  });

  test('half way down the page is half way through a scene that fills it', function (assert) {
    const start = getScrollTopForProgress(track, 0);
    const end = getScrollTopForProgress(track, 1);

    assert.strictEqual(getScrollTopForProgress(track, 0.5), (start + end) / 2);
  });

  test('a longer move takes longer', function (assert) {
    assert.true(getScrollDuration(0.3) > getScrollDuration(0.15));
  });

  test('a move backwards takes as long as the same move forwards', function (assert) {
    assert.strictEqual(getScrollDuration(-0.2), getScrollDuration(0.2));
  });

  test('a very short move is not abrupt and a very long one is not slow', function (assert) {
    assert.strictEqual(getScrollDuration(0.001), 1200);
    assert.strictEqual(getScrollDuration(1), 3200);
  });

  test('the easing starts at 0, ends at 1 and is half way at the middle', function (assert) {
    assert.strictEqual(easeInOut(0), 0);
    assert.strictEqual(easeInOut(0.5), 0.5);
    assert.strictEqual(easeInOut(1), 1);
  });

  test('the easing is slow at both ends', function (assert) {
    assert.true(easeInOut(0.1) < 0.05);
    assert.true(easeInOut(0.9) > 0.95);
  });

  test('a press on the page stops a move, and its caller is told the visitor cut it short', function (assert) {
    const ends: boolean[] = [];

    scrollSmoothlyTo(window.scrollY, 60_000, (wasInterrupted) =>
      ends.push(wasInterrupted),
    );
    track.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    assert.deepEqual(ends, [true]);
  });

  test('a press inside the controls that start moves does not stop a move', function (assert) {
    const ends: boolean[] = [];
    const control = document.createElement('div');
    const link = document.createElement('a');

    control.setAttribute('data-scroll-control', '');
    control.append(link);
    track.append(control);

    scrollSmoothlyTo(window.scrollY, 60_000, (wasInterrupted) =>
      ends.push(wasInterrupted),
    );
    link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    control.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    assert.deepEqual(ends, []);

    stopScrolling();
  });

  test('a move that is replaced by another does not tell its caller', function (assert) {
    const ends: boolean[] = [];

    scrollSmoothlyTo(window.scrollY, 60_000, (wasInterrupted) =>
      ends.push(wasInterrupted),
    );
    scrollSmoothlyTo(window.scrollY, 60_000);

    assert.deepEqual(ends, []);

    stopScrolling();
  });
});
