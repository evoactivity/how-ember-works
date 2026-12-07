import { module, test } from 'qunit';

import {
  CHAPTERS,
  findChapter,
  formatChapterNumber,
  getChapterNumber,
  getChaptersInPart,
  getNextChapter,
  getPartLabel,
  getPreviousChapter,
  getSectorLetter,
  PARTS,
  SECTORS,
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
    const last = findChapter('was-it-worth-it');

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

  test('there are 13 chapters in four sectors and a closing part', function (assert) {
    assert.strictEqual(CHAPTERS.length, 13);
    assert.strictEqual(SECTORS.length, 4);
    assert.strictEqual(PARTS.length, 5);
    assert.false(PARTS.at(-1)?.isSector);
  });

  test('the closing part holds only the chapter that asks whether it was worth it', function (assert) {
    const closing = PARTS.find((part) => !part.isSector);

    assert.deepEqual(
      closing ? getChaptersInPart(closing).map((chapter) => chapter.slug) : [],
      ['was-it-worth-it'],
    );
  });

  test('the chapters are in the agreed reading order', function (assert) {
    assert.deepEqual(
      CHAPTERS.map((chapter) => chapter.slug),
      [
        'why-a-virtual-machine',
        'wire-format',
        'bytecode',
        'the-machine',
        'building-dom',
        'components',
        'one-render-writes-the-next',
        'tags-and-revisions',
        'anatomy-of-an-update',
        'conditionals-and-lists',
        'routes-are-components',
        'server-rendering',
        'was-it-worth-it',
      ],
    );
  });

  test('chapter numbers are shown in hexadecimal with two digits', function (assert) {
    assert.strictEqual(
      formatChapterNumber(findChapter('why-a-virtual-machine')),
      '0x01',
    );
    assert.strictEqual(
      formatChapterNumber(findChapter('conditionals-and-lists')),
      '0x0A',
    );
    assert.strictEqual(
      formatChapterNumber(findChapter('was-it-worth-it')),
      '0x0D',
    );
  });

  test('sectors are lettered from A, and the closing part has no letter', function (assert) {
    assert.deepEqual(
      SECTORS.map((part) => getSectorLetter(part)),
      ['A', 'B', 'C', 'D'],
    );
    assert.strictEqual(
      getSectorLetter(findChapter('was-it-worth-it').part),
      null,
    );
  });

  test('a part is labelled with its sector, or as the closing part', function (assert) {
    assert.strictEqual(
      getPartLabel(findChapter('components').part),
      'Sector B',
    );
    assert.strictEqual(
      getPartLabel(findChapter('routes-are-components').part),
      'Sector D',
    );
    assert.strictEqual(
      getPartLabel(findChapter('server-rendering').part),
      'Sector D',
    );
    assert.strictEqual(
      getPartLabel(findChapter('was-it-worth-it').part),
      'Closing',
    );
  });

  test('looking up an unknown slug throws', function (assert) {
    assert.throws(
      () => findChapter('no-such-chapter'),
      /no chapter with the slug/,
    );
  });
});
