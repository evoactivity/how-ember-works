import { module, test } from 'qunit';

import { getShotAt, type Keyframe } from '#app/stage/camera-path.ts';
import {
  clamp,
  damp,
  lerp,
  progressBetween,
  smoothstep,
} from '#app/stage/math.ts';

module('Unit | stage | math', function () {
  test('clamp limits a value to a range, which is 0 to 1 unless given', function (assert) {
    assert.strictEqual(clamp(-2), 0);
    assert.strictEqual(clamp(0.4), 0.4);
    assert.strictEqual(clamp(7), 1);
    assert.strictEqual(clamp(7, 2, 5), 5);
  });

  test('lerp moves from one value to another', function (assert) {
    assert.strictEqual(lerp(10, 20, 0), 10);
    assert.strictEqual(lerp(10, 20, 0.5), 15);
    assert.strictEqual(lerp(10, 20, 1), 20);
  });

  test('progressBetween is 0 before a range, 1 after it, and linear inside it', function (assert) {
    assert.strictEqual(progressBetween(0.1, 0.2, 0.4), 0);
    assert.strictEqual(progressBetween(0.5, 0.2, 0.4), 1);
    assert.true(Math.abs(progressBetween(0.3, 0.2, 0.4) - 0.5) < 1e-9);
  });

  test('smoothstep starts and ends flat', function (assert) {
    assert.strictEqual(smoothstep(0), 0);
    assert.strictEqual(smoothstep(0.5), 0.5);
    assert.strictEqual(smoothstep(1), 1);
    assert.true(smoothstep(0.1) < 0.1);
    assert.true(smoothstep(0.9) > 0.9);
  });

  test('damp moves part of the way, and the same distance however time is divided', function (assert) {
    const inOneStep = damp(0, 100, 5, 0.2);
    const inTwoSteps = damp(damp(0, 100, 5, 0.1), 100, 5, 0.1);

    assert.true(inOneStep > 0);
    assert.true(inOneStep < 100);
    assert.true(Math.abs(inOneStep - inTwoSteps) < 1e-9);
    assert.strictEqual(damp(3, 100, 5, 0), 3);
  });
});

module('Unit | stage | camera path', function () {
  const keyframes: Keyframe[] = [
    { at: 0, position: [0, 0, 0], target: [0, 0, -1], fov: 40 },
    { at: 0.5, position: [10, 0, 0], target: [10, 0, -1], fov: 50 },
    { at: 1, position: [10, 10, 0], target: [10, 10, -1], fov: 30 },
  ];

  test('the camera is exactly at each keyframe when the progress reaches it', function (assert) {
    assert.deepEqual(getShotAt(keyframes, 0).position, [0, 0, 0]);
    assert.deepEqual(getShotAt(keyframes, 0.5).position, [10, 0, 0]);
    assert.deepEqual(getShotAt(keyframes, 1).position, [10, 10, 0]);
  });

  test('progress outside the path holds the first or last keyframe', function (assert) {
    assert.deepEqual(getShotAt(keyframes, -1).position, [0, 0, 0]);
    assert.deepEqual(getShotAt(keyframes, 2).position, [10, 10, 0]);
  });

  test('the field of view changes evenly between keyframes', function (assert) {
    assert.strictEqual(getShotAt(keyframes, 0.25).fov, 45);
    assert.strictEqual(getShotAt(keyframes, 0.75).fov, 40);
  });

  test('the camera moves without a jump across a keyframe', function (assert) {
    const before = getShotAt(keyframes, 0.4999).position;
    const after = getShotAt(keyframes, 0.5001).position;

    assert.true(Math.abs(before[0] - after[0]) < 0.01);
    assert.true(Math.abs(before[1] - after[1]) < 0.01);
  });

  test('a path with no keyframes is an error', function (assert) {
    assert.throws(() => getShotAt([], 0), /at least one keyframe/);
  });
});
