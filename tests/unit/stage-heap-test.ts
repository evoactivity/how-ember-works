import { module, test } from 'qunit';

import {
  CELL_HEIGHT,
  formatAddress,
  getCellCentre,
  getHeap,
  getInstructionSize,
  getRowAtHeight,
  HEAP_COLUMNS,
  HEAP_ROWS,
  HEAP_SIZE,
  packWords,
} from '#app/stage/heap.ts';
import { fixture, heap } from '#app/stage/program.ts';
import toggle from '#app/traces/toggle.json';

import type { Fixture } from '#app/traces/fixture.ts';

module('Unit | stage | heap', function () {
  test('the wall has one cell for every word of the heap', function (assert) {
    assert.strictEqual(HEAP_SIZE, 0x100000);
    assert.strictEqual(HEAP_COLUMNS * HEAP_ROWS, HEAP_SIZE);
  });

  test('the words are the raw words of every instruction, in address order', function (assert) {
    const expected = fixture.instructions.flatMap((instruction) =>
      instruction.raw.map((word) => word >>> 0),
    );

    assert.deepEqual(heap.words, expected);
  });

  test('the shared routines come first and the template follows them', function (assert) {
    assert.strictEqual(heap.regions[0]?.start, 0);
    assert.strictEqual(heap.template.start, heap.sharedEnd);
    assert.strictEqual(heap.template.end, heap.words.length);
    assert.strictEqual(heap.template.kind, 'template');
  });

  test('a region is labelled with the routine name or the template file name', function (assert) {
    assert.deepEqual(
      heap.regions.map((region) => region.label),
      [
        'main',
        'trusting non dynamic append',
        'cautious non dynamic append',
        'trusting append',
        'cautious append',
        'hello.gts',
      ],
    );
  });

  test('a fixture with more than one template uses the first as the rendered one', function (assert) {
    const toggleHeap = getHeap(toggle as unknown as Fixture);

    assert.strictEqual(toggleHeap.template.label, 'toggle.gts');
    assert.strictEqual(toggleHeap.template.start, toggleHeap.sharedEnd);
  });

  test('a cell centre is half a cell in from the corner of its cell', function (assert) {
    assert.deepEqual(getCellCentre(0), [0.5, CELL_HEIGHT / 2, 0]);
    assert.deepEqual(getCellCentre(346), [346.5, CELL_HEIGHT / 2, 0]);
    assert.deepEqual(getCellCentre(HEAP_COLUMNS + 2), [
      2.5,
      CELL_HEIGHT * 1.5,
      0,
    ]);
  });

  test('a height maps to a row and stays inside the wall', function (assert) {
    assert.strictEqual(getRowAtHeight(0), 0);
    assert.strictEqual(getRowAtHeight(CELL_HEIGHT * 3.5), 3);
    assert.strictEqual(getRowAtHeight(-5), 0);
    assert.strictEqual(getRowAtHeight(1e9), HEAP_ROWS - 1);
  });

  test('words are packed as four bytes with the most significant first', function (assert) {
    const bytes = packWords([0x00000130, 0xfffffffe], 1);

    assert.strictEqual(bytes.length, HEAP_COLUMNS * 4);
    assert.deepEqual(
      [...bytes.slice(0, 8)],
      [0x00, 0x00, 0x01, 0x30, 0xff, 0xff, 0xff, 0xfe],
    );
    assert.deepEqual([...bytes.slice(8, 12)], [0, 0, 0, 0]);
  });

  test('an address is written as five hexadecimal digits', function (assert) {
    assert.strictEqual(formatAddress(0), '0x00000');
    assert.strictEqual(formatAddress(346), '0x0015A');
    assert.strictEqual(formatAddress(HEAP_SIZE - 1), '0xFFFFF');
  });

  test('the size of an instruction is read from bits 8 and 9 of its first word', function (assert) {
    const sizes = fixture.instructions.map((instruction) =>
      getInstructionSize(instruction.raw[0] ?? 0),
    );

    assert.deepEqual(
      sizes,
      fixture.instructions.map((instruction) => instruction.size),
    );
  });
});
