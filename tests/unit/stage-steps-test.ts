import { module, test } from 'qunit';

import { BEATS } from '#app/stage/directors/descent.ts';
import { STEPS } from '#app/stage/directors/index.ts';
import {
  getRestOfStep,
  getStepNumberAt,
  parseStepNumber,
} from '#app/stage/steps.ts';

const steps = [
  { from: 0.1, rest: 0.2 },
  { from: 0.4, rest: 0.5 },
  { from: 0.8, rest: 1 },
];

module('Unit | stage | steps', function () {
  test('a scene is at step 0 before its first step begins', function (assert) {
    assert.strictEqual(getStepNumberAt(steps, 0), 0);
    assert.strictEqual(getStepNumberAt(steps, 0.09), 0);
  });

  test('a scene is at a step from where that step begins', function (assert) {
    assert.strictEqual(getStepNumberAt(steps, 0.1), 1);
    assert.strictEqual(getStepNumberAt(steps, 0.39), 1);
    assert.strictEqual(getStepNumberAt(steps, 0.4), 2);
    assert.strictEqual(getStepNumberAt(steps, 1), 3);
  });

  test('a step rests where it says, and step 0 rests at the start of the scene', function (assert) {
    assert.strictEqual(getRestOfStep(steps, 0), 0);
    assert.strictEqual(getRestOfStep(steps, 1), 0.2);
    assert.strictEqual(getRestOfStep(steps, 3), 1);
  });

  test("a scene is at a step when it is at that step's rest", function (assert) {
    for (const number of [1, 2, 3]) {
      assert.strictEqual(
        getStepNumberAt(steps, getRestOfStep(steps, number)),
        number,
      );
    }
  });

  test('the step in an address is read as a number', function (assert) {
    assert.strictEqual(parseStepNumber('2', steps), 2);
    assert.strictEqual(parseStepNumber(3, steps), 3);
  });

  test('an address with no step, or one that is not a whole number above 0, means step 0', function (assert) {
    assert.strictEqual(parseStepNumber(undefined, steps), 0);
    assert.strictEqual(parseStepNumber(null, steps), 0);
    assert.strictEqual(parseStepNumber('', steps), 0);
    assert.strictEqual(parseStepNumber('two', steps), 0);
    assert.strictEqual(parseStepNumber('1.5', steps), 0);
    assert.strictEqual(parseStepNumber('-1', steps), 0);
  });

  test('a step past the last one means the last one', function (assert) {
    assert.strictEqual(parseStepNumber('9', steps), 3);
  });

  test('a scene with no steps is always at step 0', function (assert) {
    assert.strictEqual(getStepNumberAt([], 0.5), 0);
    assert.strictEqual(getRestOfStep([], 2), 0);
    assert.strictEqual(parseStepNumber('2', []), 0);
  });

  test('the descent has one step for each caption and the resting scene has none', function (assert) {
    assert.strictEqual(STEPS.descent.length, BEATS.length);
    assert.strictEqual(STEPS.idle.length, 0);
  });
});
