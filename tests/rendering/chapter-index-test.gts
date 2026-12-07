import { findAll, render } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import { CHAPTERS, PARTS } from '#app/chapters.ts';
import ChapterIndex from '#components/chapter-index.gts';

import type Owner from '@ember/owner';

module('Rendering | ChapterIndex', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    // `<LinkTo>` needs the router's map to build its URLs. Test owners have this method.
    (this.owner as unknown as Owner & { setupRouter(): void }).setupRouter();
  });

  test('it lists every chapter in order, with a link to its page', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    assert.deepEqual(
      findAll('ol a').map((link) => link.getAttribute('href')),
      CHAPTERS.map((chapter) => `/${chapter.slug}`),
    );
  });

  test('its heading is Index', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    assert.dom('#index h2').hasText('Index');
    assert.dom('#index > header > :first-child').hasTagName('h2');
  });

  test('it numbers the chapters in hexadecimal', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    const numbers = findAll('ol a > span:first-child').map((number) =>
      (number.textContent ?? '').trim(),
    );

    assert.strictEqual(numbers[0], '0x01');
    assert.strictEqual(numbers[9], '0x0A');
    assert.strictEqual(numbers.at(-1), '0x0D');
  });

  test('it counts the chapters and the sectors', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    assert.dom('#index > header').includesText('13 chapters');
    assert.dom('#index > header').includesText('4 sectors');
  });

  test('it groups the chapters into four sectors and a closing part', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    const labels = findAll('#index > section > header > p:first-child').map(
      (label) => (label.textContent ?? '').trim(),
    );

    assert.strictEqual(labels.length, PARTS.length);
    assert.deepEqual(labels, [
      'Sector A',
      'Sector B',
      'Sector C',
      'Sector D',
      'Closing',
    ]);
    assert
      .dom('#index > section:first-of-type h3')
      .hasText('From template to program');
  });

  test('it says which chapters are not built', async function (assert) {
    await render(<template><ChapterIndex /></template>);

    assert.dom('ol a').includesText('In construction');
  });
});
