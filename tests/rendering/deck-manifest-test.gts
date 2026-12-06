import { findAll, render } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import { CHAPTERS, PARTS } from '#app/chapters.ts';
import DeckManifest from '#components/deck-manifest.gts';

import type Owner from '@ember/owner';

module('Rendering | DeckManifest', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    // `<LinkTo>` needs the router's map to build its URLs. Test owners have this method.
    (this.owner as unknown as Owner & { setupRouter(): void }).setupRouter();
  });

  test('it lists every deck in order, with a link to its page', async function (assert) {
    await render(<template><DeckManifest /></template>);

    assert.deepEqual(
      findAll('ol a').map((link) => link.getAttribute('href')),
      CHAPTERS.map((chapter) => `/${chapter.slug}`),
    );
  });

  test('its heading is Index', async function (assert) {
    await render(<template><DeckManifest /></template>);

    assert.dom('#decks h2').hasText('Index');
    assert.dom('#decks > header > :first-child').hasTagName('h2');
  });

  test('it numbers the decks with two digits', async function (assert) {
    await render(<template><DeckManifest /></template>);

    assert.dom('ol a').includesText('01');
    assert.dom('#decks').includesText('13');
  });

  test('it groups the decks into sectors', async function (assert) {
    await render(<template><DeckManifest /></template>);

    assert.dom('#decks > section').exists({ count: PARTS.length });
    assert.dom('#decks > section:first-of-type').includesText('Sector A');
    assert
      .dom('#decks > section:first-of-type h3')
      .hasText('From template to program');
  });

  test('it says which decks are not built', async function (assert) {
    await render(<template><DeckManifest /></template>);

    assert.dom('ol a').includesText('In construction');
  });
});
