import { render } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import ChapterPlaceholder from '#components/chapter-placeholder.gts';

import type Owner from '@ember/owner';

function setupRouter(owner: Owner): void {
  // `<LinkTo>` needs the router's map to build its URLs. Test owners have this method.
  (owner as unknown as Owner & { setupRouter(): void }).setupRouter();
}

module('Rendering | ChapterPlaceholder', function (hooks) {
  setupRenderingTest(hooks);

  test('it shows the sector, the chapter number, the title and the summary', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="the-machine" /></template>,
    );

    assert.dom('article > p:first-child').includesText('Sector B · 0x04');
    assert.dom('article > p:first-child').includesText('The first render');
    assert.dom('h1').hasText('The machine');
    assert.dom('article').includesText('Registers, a stack and a loop.');
  });

  test('it says the chapter is not built and what it will be built around', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="the-machine" /></template>,
    );

    assert.dom('aside').includesText('In construction');
    assert.dom('aside').includesText('A stepper over a recorded render');
  });

  test('it links to the previous and next chapters', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="the-machine" /></template>,
    );

    assert.dom('nav a:first-child').hasAttribute('href', '/bytecode');
    assert.dom('nav a:first-child').includesText('0x03');
    assert.dom('nav a:last-child').hasAttribute('href', '/building-dom');
    assert.dom('nav a:last-child').includesText('0x05');
  });

  test('the first chapter links back to the landing page', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="why-a-virtual-machine" /></template>,
    );

    assert.dom('nav a:first-child').hasAttribute('href', '/');
    assert.dom('nav a:first-child').includesText('The surface');
  });

  test('the last chapter has no next link', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="was-it-worth-it" /></template>,
    );

    assert.dom('nav a').exists({ count: 1 });
  });

  test('the closing chapter is labelled Closing and not as a sector', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="was-it-worth-it" /></template>,
    );

    assert.dom('article > p:first-child').includesText('Closing · 0x0D');
    assert.dom('article > p:first-child').doesNotIncludeText('Sector');
  });

  test('the routes chapter opens sector D', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="routes-are-components" /></template>,
    );

    assert.dom('article > p:first-child').includesText('Sector D · 0x0B');
    assert.dom('nav a:last-child').hasAttribute('href', '/server-rendering');
  });

  test('the components chapter is in sector B', async function (assert) {
    setupRouter(this.owner);

    await render(
      <template><ChapterPlaceholder @slug="components" /></template>,
    );

    assert.dom('article > p:first-child').includesText('Sector B · 0x06');
  });
});
