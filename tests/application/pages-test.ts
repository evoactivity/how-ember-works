import { click, currentURL, find, findAll, visit } from '@ember/test-helpers';
import { setupApplicationTest } from 'ember-qunit';
import { module, test } from 'qunit';

import { CHAPTERS } from '#app/chapters.ts';
import { heap } from '#app/stage/program.ts';

module('Application | pages', function (hooks) {
  setupApplicationTest(hooks);

  test('the landing page has the title and tells the story of the descent', async function (assert) {
    await visit('/');

    assert.dom('h1').hasText('How Ember Works');
    assert.dom('[data-scene="descent"] ol > li').exists({ count: 6 });
    assert
      .dom('[data-scene="descent"]')
      .includesText('This wall is the machine’s memory.');
    assert.strictEqual(document.title, 'How Ember Works');
  });

  test('the box that reveals each line of the title shows the same word as the line', async function (assert) {
    await visit('/');

    const lines = findAll('h1 > span');

    assert.strictEqual(lines.length, 3);

    for (const line of lines) {
      assert.strictEqual(
        line.getAttribute('data-text'),
        line.textContent.trim(),
      );
    }
  });

  test('the numbers on the landing page come from the recorded heap', async function (assert) {
    await visit('/');

    const templateWords = heap.template.end - heap.template.start;

    assert
      .dom('[data-scene="descent"]')
      .includesText(`The first ${heap.sharedEnd} cells`);
    assert
      .dom('[data-scene="descent"]')
      .includesText(`into ${templateWords} numbers`);
    assert
      .dom('[data-scene="descent"]')
      .includesText('It is called the heap. It starts with 1,048,576 cells.');
  });

  test('the landing page shows the template that is compiled', async function (assert) {
    await visit('/');

    assert
      .dom('[data-scene="descent"] pre')
      .includesText('<h1>Hello {{@name}}</h1>');
  });

  test('the landing page asks the stage for the descent', async function (assert) {
    await visit('/');

    const stage = this.owner.lookup('service:stage');

    assert.strictEqual(stage.input.director, 'descent');
  });

  test('leaving the landing page puts the stage back to rest', async function (assert) {
    await visit('/');
    await visit('/the-machine');

    const stage = this.owner.lookup('service:stage');

    assert.strictEqual(stage.input.director, 'idle');
    assert.strictEqual(stage.input.progress, 0);
  });

  test('at the top of the landing page only the title takes the pointer', async function (assert) {
    await visit('/');

    assert
      .dom('[data-scene="descent"] header')
      .hasAttribute('data-readable', 'true');
    assert.dom('[data-scene="descent"] ol > li[data-readable]').doesNotExist();
  });

  test('with no step in the address the instruments have one link, Begin, to step 1', async function (assert) {
    await visit('/');

    assert.dom('footer [data-scene-stepper] a').exists({ count: 1 });
    assert.dom('footer [data-scene-stepper] a').hasText('Begin ↓');
    assert
      .dom('footer [data-scene-stepper] a')
      .hasAttribute('href', '/?step=1');
  });

  test('with a step in the address there are links to the step before and the step after', async function (assert) {
    await visit('/?step=3');

    assert.deepEqual(
      findAll('[data-scene-stepper] a').map((link) => [
        (link.textContent ?? '').trim().replace(/\s+/g, ' '),
        link.getAttribute('href'),
      ]),
      [
        ['↑ Previous', '/?step=2'],
        ['Next ↓', '/?step=4'],
      ],
    );
  });

  test('Previous at step 1 leads to the address with no step', async function (assert) {
    await visit('/?step=1');

    assert.dom('[data-scene-stepper] a:first-child').hasAttribute('href', '/');
  });

  test('Next is not a link at the last step', async function (assert) {
    await visit('/?step=6');

    assert.dom('[data-scene-stepper] a').exists({ count: 1 });
    assert.dom('[data-scene-stepper] [aria-disabled="true"]').hasText('Next ↓');
  });

  test('pressing Next puts the next step in the address', async function (assert) {
    await visit('/?step=2');
    await click('[data-scene-stepper] a:last-child');

    assert.strictEqual(currentURL(), '/?step=3');

    await click('[data-scene-stepper] a:last-child');

    assert.strictEqual(currentURL(), '/?step=4');
    assert.dom('[data-scene="descent"]').exists();
  });

  test('pressing Previous puts the step before in the address', async function (assert) {
    await visit('/?step=2');
    await click('[data-scene-stepper] a:first-child');

    assert.strictEqual(currentURL(), '/?step=1');
  });

  test('the whole area of the stepping links takes the pointer, so that no press falls through to the page', async function (assert) {
    await visit('/?step=6');

    const stepper = find('[data-scene-stepper]');
    const unavailable = find('[data-scene-stepper] [aria-disabled="true"]');

    assert.true(stepper?.hasAttribute('data-scroll-control'));
    assert.strictEqual(
      stepper ? getComputedStyle(stepper).pointerEvents : null,
      'auto',
    );
    assert.strictEqual(
      unavailable ? getComputedStyle(unavailable).pointerEvents : null,
      'auto',
    );
  });

  test('the step count is not shown', async function (assert) {
    await visit('/?step=3');

    assert.dom('[data-scene-stepper]').doesNotIncludeText('/ 06');
  });

  test('Home on the landing page leads to the address with no step', async function (assert) {
    await visit('/?step=4');
    await click('header nav a:first-child');

    assert.strictEqual(currentURL(), '/');
  });

  test('coming back to the landing page starts the scene from the beginning', async function (assert) {
    await visit('/?step=4');
    await visit('/the-machine');
    await click('header nav a:first-child');

    assert.strictEqual(currentURL(), '/');
    assert.dom('[data-scene-stepper] a').hasText('Begin ↓');
  });

  test('the captions have no buttons of their own', async function (assert) {
    await visit('/');

    assert.dom('[data-scene="descent"] button').doesNotExist();
  });

  test('a chapter page has no links for stepping through a scene', async function (assert) {
    await visit('/the-machine');

    assert.dom('[data-scene-stepper]').doesNotExist();
  });

  test('the landing page links to every chapter', async function (assert) {
    await visit('/');

    assert.dom('#index ol a').exists({ count: CHAPTERS.length });
  });

  test('the Index link in the instruments points at the index', async function (assert) {
    await visit('/the-machine');

    assert.dom('header nav a:nth-child(2)').hasAttribute('href', '/#index');
  });

  test('the landing page offers to start at the first chapter', async function (assert) {
    await visit('/');
    await click('[data-scene="descent"] a[href="/why-a-virtual-machine"]');

    assert.strictEqual(currentURL(), '/why-a-virtual-machine');
  });

  test('the landing page leads into the machine', async function (assert) {
    await visit('/');
    await click('[data-scene="descent"] a[href="/the-machine"]');

    assert.strictEqual(currentURL(), '/the-machine');
  });

  for (const chapter of CHAPTERS) {
    test(`the chapter "${chapter.title}" has a page`, async function (assert) {
      await visit(`/${chapter.slug}`);

      assert.dom('h1').hasText(chapter.title);
      assert.strictEqual(document.title, `${chapter.title} · How Ember Works`);
    });
  }

  test('the next link on a chapter opens the next chapter', async function (assert) {
    await visit('/the-machine');
    await click('article nav a:last-child');

    assert.strictEqual(currentURL(), '/building-dom');
    assert.dom('h1').hasText('Building real DOM');
  });

  test('the instruments are on every page', async function (assert) {
    await visit('/the-machine');

    assert.dom('header nav').includesText('Index');
    assert.dom('footer [data-status]').exists();
    assert.dom('footer button').doesNotExist();
    assert.dom('footer').includesText('Recorded from Ember');
  });

  test('the first link in the instruments leads home', async function (assert) {
    await visit('/the-machine');

    assert.dom('header nav a:first-child').hasText('Home');

    await click('header nav a:first-child');

    assert.strictEqual(currentURL(), '/');
  });

  test('the links come before the logo, and the heap counter after it', async function (assert) {
    await visit('/');

    assert.dom('header > :first-child').hasTagName('nav');
    assert.dom('header > :last-child [data-heap-counter]').exists();
  });

  test('the heap counter shows the cells written before any template is compiled, at the top of the landing page', async function (assert) {
    await visit('/');

    assert
      .dom('header [data-heap-counter] strong')
      .hasText(String(heap.sharedEnd));
    assert.dom('header [data-heap-counter]').includesText('1,048,576 cells');
  });

  test('the heap counter shows every cell written on a chapter page', async function (assert) {
    await visit('/the-machine');

    assert.dom('[data-heap-counter] strong').hasText(String(heap.template.end));
  });

  test('the heap counter follows the scene from one page to the next', async function (assert) {
    await visit('/the-machine');
    await visit('/');

    assert.dom('[data-heap-counter] strong').hasText(String(heap.sharedEnd));
  });

  test('the instruments line up with the text of the landing page on both sides', async function (assert) {
    await visit('/');

    const links = find('header nav')?.getBoundingClientRect();
    const counter = find('[data-heap-counter]')?.getBoundingClientRect();
    const title = find('[data-scene="descent"] h1')?.getBoundingClientRect();
    const index = find('#index > header')?.getBoundingClientRect();

    assert.strictEqual(
      Math.round(links?.left ?? -1),
      Math.round(title?.left ?? -2),
    );
    assert.strictEqual(
      Math.round(links?.left ?? -1),
      Math.round(index?.left ?? -2),
    );
    assert.strictEqual(
      Math.round(counter?.right ?? -1),
      Math.round(index?.right ?? -2),
    );
  });

  test('the instruments line up with the text of a chapter page on both sides', async function (assert) {
    await visit('/the-machine');

    const links = find('header nav')?.getBoundingClientRect();
    const counter = find('[data-heap-counter]')?.getBoundingClientRect();
    const footerNav = find('article nav')?.getBoundingClientRect();

    assert.strictEqual(
      Math.round(links?.left ?? -1),
      Math.round(footerNav?.left ?? -2),
    );
    assert.strictEqual(
      Math.round(counter?.right ?? -1),
      Math.round(footerNav?.right ?? -2),
    );
  });

  test('the Ember logo is at the top of every page and links to the Ember site', async function (assert) {
    await visit('/the-machine');

    assert
      .dom('header a[href="https://emberjs.com"] svg title')
      .hasText('Ember');

    await visit('/');

    assert
      .dom('header a[href="https://emberjs.com"] svg title')
      .hasText('Ember');
  });
});
