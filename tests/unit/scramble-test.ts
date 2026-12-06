import { module, test } from 'qunit';

import {
  CHANGE_EVERY,
  FIRST_SETTLES_AT,
  getSettleTime,
  scrambleText,
  SETTLE_STAGGER,
} from '#utils/scramble.ts';

const word = 'EMBER';
const settled = getSettleTime(word.length - 1);

module('Unit | scramble', function () {
  test('no letter has settled at the start', function (assert) {
    const shown = scrambleText('ZZZZZ', 0);

    assert.strictEqual(shown.length, 5);
    assert.notStrictEqual(shown, 'ZZZZZ');
  });

  test('every letter has settled once the last one has', function (assert) {
    assert.strictEqual(scrambleText(word, settled), word);
    assert.strictEqual(scrambleText(word, settled + 5000), word);
  });

  test('the letters settle one at a time, from the left', function (assert) {
    for (let count = 1; count <= word.length; count++) {
      const shown = scrambleText(word, getSettleTime(count - 1));

      assert.strictEqual(shown.slice(0, count), word.slice(0, count));
    }
  });

  test('each letter settles a fixed time after the one before', function (assert) {
    assert.strictEqual(getSettleTime(0), FIRST_SETTLES_AT);
    assert.strictEqual(getSettleTime(3) - getSettleTime(2), SETTLE_STAGGER);
  });

  test('the text keeps its length while it changes', function (assert) {
    for (let elapsed = 0; elapsed < settled; elapsed += 17) {
      assert.strictEqual(scrambleText(word, elapsed).length, word.length);
    }
  });

  test('only capital letters and digits are shown', function (assert) {
    for (let elapsed = 0; elapsed < settled; elapsed += 17) {
      assert.true(/^[A-Z0-9]+$/.test(scrambleText(word, elapsed)));
    }
  });

  test('the characters change as time passes', function (assert) {
    const seen = new Set<string>();

    for (let elapsed = 0; elapsed < FIRST_SETTLES_AT; elapsed += CHANGE_EVERY) {
      seen.add(scrambleText('ZZZZZ', elapsed));
    }

    assert.true(seen.size > 3);
  });

  test('the same moment always shows the same characters', function (assert) {
    assert.strictEqual(scrambleText(word, 100), scrambleText(word, 100));
    assert.strictEqual(scrambleText(word, 100), scrambleText(word, 101));
  });

  test('a space is never replaced', function (assert) {
    assert.strictEqual(scrambleText('A B', 0).charAt(1), ' ');
  });
});
