import { render } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import DeckPlaceholder from '#components/deck-placeholder.gts';

import type Owner from '@ember/owner';

function setupRouter(owner: Owner): void {
  // `<LinkTo>` needs the router's map to build its URLs. Test owners have this method.
  (owner as unknown as Owner & { setupRouter(): void }).setupRouter();
}

module('Rendering | DeckPlaceholder', function (hooks) {
  setupRenderingTest(hooks);

  test('it shows the deck number, sector, title and summary', async function (assert) {
    setupRouter(this.owner);

    await render(<template><DeckPlaceholder @slug="the-machine" /></template>);

    assert.dom('article > p:first-child').includesText('Deck 04 / 13');
    assert.dom('article > p:first-child').includesText('The first render');
    assert.dom('h1').hasText('The machine');
    assert.dom('article').includesText('Registers, a stack and a loop.');
  });

  test('it says the deck is not built and what it will be built around', async function (assert) {
    setupRouter(this.owner);

    await render(<template><DeckPlaceholder @slug="the-machine" /></template>);

    assert.dom('aside').includesText('In construction');
    assert.dom('aside').includesText('A stepper over a recorded render');
  });

  test('it links to the previous and next decks', async function (assert) {
    setupRouter(this.owner);

    await render(<template><DeckPlaceholder @slug="the-machine" /></template>);

    assert.dom('nav a:first-child').hasAttribute('href', '/bytecode');
    assert.dom('nav a:first-child').includesText('Deck 03');
    assert.dom('nav a:last-child').hasAttribute('href', '/building-dom');
    assert.dom('nav a:last-child').includesText('Deck 05');
  });

  test('the first deck links back to the landing page', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><DeckPlaceholder @slug="why-a-virtual-machine" /></template>,
    );

    assert.dom('nav a:first-child').hasAttribute('href', '/');
    assert.dom('nav a:first-child').includesText('The surface');
  });

  test('the last deck has no next link', async function (assert) {
    setupRouter(this.owner);

    await render(<template><DeckPlaceholder @slug="trade-offs" /></template>);

    assert.dom('nav a').exists({ count: 1 });
  });
});
