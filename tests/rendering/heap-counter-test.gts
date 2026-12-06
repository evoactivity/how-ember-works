import { find, render, settled } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import { heap } from '#app/stage/program.ts';
import HeapCounter from '#components/heap-counter.gts';

module('Rendering | HeapCounter', function (hooks) {
  setupRenderingTest(hooks);

  test('it shows the cells written and the size of the heap', async function (assert) {
    await render(<template><HeapCounter /></template>);

    assert.dom('[data-heap-counter]').includesText('Heap');
    assert.dom('[data-heap-counter] strong').hasText(String(heap.template.end));
    assert.dom('[data-heap-counter]').includesText('/ 1,048,576 cells');
  });

  test('it changes when a page moves the scene', async function (assert) {
    const stage = this.owner.lookup('service:stage');

    await render(<template><HeapCounter /></template>);

    stage.direct('descent', 0);
    await settled();

    assert.dom('[data-heap-counter] strong').hasText(String(heap.sharedEnd));

    stage.direct('descent', 1);
    await settled();

    assert.dom('[data-heap-counter] strong').hasText(String(heap.template.end));
  });

  test('the number flashes when a cell is written in the same scene', async function (assert) {
    const stage = this.owner.lookup('service:stage');
    stage.direct('descent', 0);

    await render(<template><HeapCounter /></template>);

    assert.strictEqual(find('strong')?.getAnimations().length, 0);

    stage.direct('descent', 1);
    await settled();

    assert.strictEqual(find('strong')?.getAnimations().length, 1);
  });

  test('the number does not flash when the scene changes', async function (assert) {
    const stage = this.owner.lookup('service:stage');
    stage.direct('descent', 0);

    await render(<template><HeapCounter /></template>);

    stage.direct('idle');
    await settled();

    assert.dom('strong').hasText(String(heap.template.end));
    assert.strictEqual(find('strong')?.getAnimations().length, 0);
  });

  test('the number does not flash when the count stays the same', async function (assert) {
    const stage = this.owner.lookup('service:stage');
    stage.direct('descent', 0);

    await render(<template><HeapCounter /></template>);

    stage.direct('descent', 0.3);
    await settled();

    assert.strictEqual(find('strong')?.getAnimations().length, 0);
  });
});
