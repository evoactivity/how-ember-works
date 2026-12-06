import { module, test } from 'qunit';

import {
  CHAPTERS,
  findChapter,
  getChapterNumber,
  getChaptersInPart,
  getNextChapter,
  getPreviousChapter,
  PARTS,
} from '#app/chapters.ts';

const templates = import.meta.glob('../../app/templates/*.gts');

module('Unit | chapters', function () {
  test('every slug is used once', function (assert) {
    const slugs = CHAPTERS.map((chapter) => chapter.slug);

    assert.strictEqual(new Set(slugs).size, slugs.length);
  });

  test('every chapter has a template', function (assert) {
    const missing = CHAPTERS.filter(
      (chapter) => !(`../../app/templates/${chapter.slug}.gts` in templates),
    ).map((chapter) => chapter.slug);

    assert.deepEqual(missing, []);
  });

  test('every chapter belongs to a part, and the parts cover every chapter in order', function (assert) {
    const inPartOrder = PARTS.flatMap((part) => getChaptersInPart(part));

    assert.deepEqual(inPartOrder, CHAPTERS);
  });

  test('chapters are numbered from 1 in reading order', function (assert) {
    assert.deepEqual(
      CHAPTERS.map((chapter) => getChapterNumber(chapter)),
      CHAPTERS.map((_, index) => index + 1),
    );
  });

  test('the first chapter has no previous chapter and the last has no next chapter', function (assert) {
    const first = findChapter('why-a-virtual-machine');
    const last = findChapter('trade-offs');

    assert.strictEqual(CHAPTERS[0], first);
    assert.strictEqual(CHAPTERS.at(-1), last);
    assert.strictEqual(getPreviousChapter(first), undefined);
    assert.strictEqual(getNextChapter(last), undefined);
  });

  test('previous and next step through the reading order', function (assert) {
    const machine = findChapter('the-machine');

    assert.strictEqual(getPreviousChapter(machine)?.slug, 'bytecode');
    assert.strictEqual(getNextChapter(machine)?.slug, 'building-dom');
  });

  test('looking up an unknown slug throws', function (assert) {
    assert.throws(
      () => findChapter('no-such-chapter'),
      /no chapter with the slug/,
    );
  });
});
