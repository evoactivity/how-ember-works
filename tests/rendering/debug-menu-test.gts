import { click, render, settled } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import DebugMenu from '#components/debug-menu.gts';

async function press(key: { code: string; key: string; shiftKey?: boolean }) {
  document.dispatchEvent(new KeyboardEvent('keydown', key));
  await settled();
}

const openKey = { code: 'KeyD', key: 'D', shiftKey: true };

module('Rendering | DebugMenu', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    sessionStorage.removeItem('debug-menu');
  });

  hooks.afterEach(function () {
    sessionStorage.removeItem('debug-menu');
  });

  test('it is closed until Shift and D are pressed', async function (assert) {
    await render(<template><DebugMenu /></template>);

    assert.dom('[data-debug-menu]').doesNotExist();

    await press(openKey);

    assert.dom('[data-debug-menu]').exists();
    assert.dom('[data-debug-readout]').hasText('Running');
  });

  test('Shift and D closes it again', async function (assert) {
    await render(<template><DebugMenu /></template>);
    await press(openKey);
    await press(openKey);

    assert.dom('[data-debug-menu]').doesNotExist();
  });

  test('it is still open after a reload, until it is closed', async function (assert) {
    sessionStorage.setItem('debug-menu', 'open');

    await render(<template><DebugMenu /></template>);

    assert.dom('[data-debug-menu]').exists();
  });

  test('Pause stops the clock of the scene and shows the frame it stopped on', async function (assert) {
    const { clock } = this.owner.lookup('service:stage');
    clock.tick(2);

    await render(<template><DebugMenu /></template>);
    await press(openKey);
    await click('[data-debug-menu] div button:nth-child(3)');

    assert.true(clock.isPaused);
    assert.dom('[data-debug-menu] div button:nth-child(3)').hasText('Play');
    assert.dom('[data-debug-readout]').includesText('Frame 120');
    assert.dom('[data-debug-readout]').includesText('2.000 s');
  });

  test('a step moves the scene by one frame and stops it', async function (assert) {
    const { clock } = this.owner.lookup('service:stage');
    clock.tick(2);

    await render(<template><DebugMenu /></template>);
    await press(openKey);
    await click('[data-debug-menu] div button:nth-child(4)');

    assert.true(clock.isPaused);
    assert.strictEqual(clock.frame, 121);
    assert.dom('[data-debug-readout]').includesText('Frame 121');

    await click('[data-debug-menu] div button:nth-child(2)');
    await click('[data-debug-menu] div button:nth-child(1)');

    assert.strictEqual(clock.frame, 110);
  });

  test('the keys pause and step while the menu is open', async function (assert) {
    const { clock } = this.owner.lookup('service:stage');
    clock.tick(1);

    await render(<template><DebugMenu /></template>);
    await press(openKey);
    await press({ code: 'KeyP', key: 'p' });

    assert.true(clock.isPaused);

    await press({ code: 'Period', key: '.' });
    await press({ code: 'Period', key: '.' });
    await press({ code: 'Comma', key: ',' });

    assert.strictEqual(clock.frame, 61);
  });

  test('the keys do nothing while the menu is closed', async function (assert) {
    const { clock } = this.owner.lookup('service:stage');
    clock.tick(1);

    await render(<template><DebugMenu /></template>);
    await press({ code: 'KeyP', key: 'p' });
    await press({ code: 'Period', key: '.' });

    assert.false(clock.isPaused);
    assert.strictEqual(clock.frame, 60);
  });

  test('closing the menu starts the scene again', async function (assert) {
    const { clock } = this.owner.lookup('service:stage');

    await render(<template><DebugMenu /></template>);
    await press(openKey);
    await press({ code: 'KeyP', key: 'p' });
    await click('[data-debug-menu] button[aria-label]');

    assert.false(clock.isPaused);
    assert.dom('[data-debug-menu]').doesNotExist();
  });
});
