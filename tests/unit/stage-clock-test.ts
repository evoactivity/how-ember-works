import { module, test } from 'qunit';

import { StageClock } from '#app/stage/clock.ts';

module('Unit | stage | clock', function () {
  test('it starts at frame 0 and runs', function (assert) {
    const clock = new StageClock();

    assert.strictEqual(clock.elapsed, 0);
    assert.strictEqual(clock.frame, 0);
    assert.false(clock.isPaused);
  });

  test('it advances by the real time between frames', function (assert) {
    const clock = new StageClock();

    clock.tick(0.5);
    clock.tick(0.25);

    assert.strictEqual(clock.elapsed, 0.75);
    assert.strictEqual(clock.frame, 45);
  });

  test('it does not advance while it is paused', function (assert) {
    const clock = new StageClock();

    clock.tick(1);
    clock.isPaused = true;
    clock.tick(1);

    assert.strictEqual(clock.elapsed, 1);
  });

  test('it carries on from where it stopped', function (assert) {
    const clock = new StageClock();

    clock.tick(1);
    clock.isPaused = true;
    clock.tick(5);
    clock.isPaused = false;
    clock.tick(0.5);

    assert.strictEqual(clock.elapsed, 1.5);
  });

  test('a step moves it by whole frames, forwards or backwards', function (assert) {
    const clock = new StageClock();

    clock.tick(2);
    clock.isPaused = true;
    clock.step(1);

    assert.strictEqual(clock.frame, 121);

    clock.step(-10);

    assert.strictEqual(clock.frame, 111);
  });

  test('it cannot be stepped back past the start', function (assert) {
    const clock = new StageClock();

    clock.tick(0.05);
    clock.step(-10);

    assert.strictEqual(clock.elapsed, 0);
  });
});
