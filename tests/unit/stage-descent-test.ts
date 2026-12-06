import { module, test } from 'qunit';

import {
  BEAT_FADE,
  BEATS,
  countCompiledWords,
  descent,
  DESCENT,
  getCameraHeight,
  getReadableBeat,
  isTitleReadable,
  MARKER_FADE,
  TITLE_EXIT,
} from '#app/stage/directors/descent.ts';
import { idle } from '#app/stage/directors/idle.ts';
import { countCellsWritten } from '#app/stage/directors/index.ts';
import { heap } from '#app/stage/program.ts';

const wide = { aspect: 1.6 };
const narrow = { aspect: 0.46 };
const templateWords = heap.template.end - heap.template.start;

module('Unit | stage | descent', function () {
  test('the camera only ever goes down', function (assert) {
    const heights = Array.from({ length: 101 }, (_, step) =>
      getCameraHeight(step / 100, heap),
    );
    const climbs = heights.filter(
      (height, index) => index > 0 && height > (heights[index - 1] ?? 0) + 0.2,
    );

    assert.deepEqual(climbs, []);
    assert.true((heights[0] ?? 0) > 100);
    assert.true((heights.at(-1) ?? 0) < 5);
  });

  test('no template cell is written before the compile begins', function (assert) {
    assert.strictEqual(countCompiledWords(0, heap), 0);
    assert.strictEqual(countCompiledWords(DESCENT.compileStart, heap), 0);
    assert.strictEqual(descent(0.5, heap, wide).writeHead, heap.template.start);
  });

  test('every template cell is written when the compile ends', function (assert) {
    assert.strictEqual(
      countCompiledWords(DESCENT.compileEnd, heap),
      templateWords,
    );
    assert.strictEqual(countCompiledWords(1, heap), templateWords);
  });

  test('cells are written in order and never unwritten', function (assert) {
    const counts = Array.from({ length: 101 }, (_, step) =>
      countCompiledWords(step / 100, heap),
    );
    const sorted = [...counts].sort((first, second) => first - second);

    assert.deepEqual(counts, sorted);
  });

  test('the marker appears on the first instruction of the template, at the end', function (assert) {
    assert.strictEqual(descent(0.9, heap, wide).programCounter, null);
    assert.strictEqual(
      descent(DESCENT.programCounter, heap, wide).programCounter,
      heap.template.start,
    );
    assert.strictEqual(
      descent(1, heap, wide).programCounter,
      heap.template.start,
    );
  });

  test('the marker fades in and is not switched on', function (assert) {
    const start = DESCENT.programCounter;

    assert.strictEqual(descent(start - 0.01, heap, wide).marker, 0);
    assert.strictEqual(descent(start, heap, wide).marker, 0);
    assert.strictEqual(descent(start + MARKER_FADE, heap, wide).marker, 1);
    assert.strictEqual(descent(1, heap, wide).marker, 1);

    const middle = descent(start + MARKER_FADE / 2, heap, wide).marker;

    assert.true(middle > 0.3);
    assert.true(middle < 0.7);
  });

  test('the marker is fully visible where the last step rests', function (assert) {
    assert.strictEqual(descent(BEATS[5].rest, heap, wide).marker, 1);
  });

  test('the region names are hidden during the descent and shown at the base', function (assert) {
    assert.strictEqual(descent(0.2, heap, wide).labels, 0);
    assert.strictEqual(descent(0.6, heap, wide).labels, 1);
  });

  test('the zeros in the empty cells are bright only while the camera is close to them', function (assert) {
    const middle = (DESCENT.closeToWall + DESCENT.arrival) / 2;

    assert.strictEqual(descent(0, heap, wide).emptyCells, 0);
    assert.strictEqual(descent(DESCENT.pushIn, heap, wide).emptyCells, 0);
    assert.strictEqual(descent(DESCENT.closeToWall, heap, wide).emptyCells, 1);
    assert.strictEqual(descent(middle, heap, wide).emptyCells, 1);
    assert.strictEqual(descent(DESCENT.pulledBack, heap, wide).emptyCells, 0);
    assert.strictEqual(descent(1, heap, wide).emptyCells, 0);
  });

  test('the zeros have started to fade when the camera reaches the lit row', function (assert) {
    const brightness = descent(DESCENT.arrival, heap, wide).emptyCells;

    assert.true(brightness < 0.2);
  });

  test('the camera faces the middle of the template once it has arrived', function (assert) {
    const { shot } = descent(DESCENT.facingTemplate, heap, wide);
    const centre = (heap.template.start + heap.template.end) / 2;

    assert.strictEqual(shot.position[0], centre);
    assert.strictEqual(shot.target[0], centre);
    assert.strictEqual(shot.target[2], 0);
  });

  test('the camera stays close to the wall all the way down the empty cells', function (assert) {
    const before = descent(DESCENT.pushIn, heap, wide).shot.position[2];
    const distances = Array.from(
      { length: 13 },
      (_, step) =>
        descent(
          DESCENT.closeToWall +
            (step / 12) * (DESCENT.arrival - DESCENT.closeToWall),
          heap,
          wide,
        ).shot.position[2],
    );

    assert.true(Math.max(...distances) < before / 3);
  });

  test('the camera is in front of written cells when it reaches the base', function (assert) {
    const { shot } = descent(DESCENT.arrival, heap, wide);

    // Close to the wall the frame is about seven cells wide.
    assert.true(shot.target[0] + 4 < heap.sharedEnd);
    assert.true(shot.target[0] - 4 > 0);
  });

  test('the fast move to the right covers a small part of the written cells', function (assert) {
    const start = descent(DESCENT.leavesWrittenCells, heap, wide).shot
      .position[0];
    const end = descent(DESCENT.facingTemplate, heap, wide).shot.position[0];

    assert.true(end - start > 30);
    assert.true(end - start < heap.sharedEnd / 4);
  });

  test('written cells cross the whole frame when the camera has pulled back', function (assert) {
    const { shot } = descent(DESCENT.pulledBack, heap, wide);
    // Half the width of the frame at the wall, in cells, with some to spare.
    const reach = 16;

    assert.true(shot.target[0] - reach > 0);
    assert.true(shot.target[0] + reach < heap.sharedEnd);
  });

  test('the camera has stopped moving right before the template is written', function (assert) {
    const settled = descent(DESCENT.facingTemplate, heap, wide).shot
      .position[0];
    const writing = descent(DESCENT.compileStart, heap, wide).shot.position[0];

    assert.true(DESCENT.facingTemplate < DESCENT.compileStart);
    assert.true(Math.abs(writing - settled) < 0.5);
  });

  test('the camera pulls back once it has reached the base', function (assert) {
    const close = descent(DESCENT.arrival, heap, wide).shot.position[2];
    const far = descent(DESCENT.pulledBack, heap, wide).shot.position[2];

    assert.true(far > close * 2);
  });

  test('the camera is further back over the written cells than at the template', function (assert) {
    const overWritten = descent(DESCENT.pulledBack, heap, wide).shot
      .position[2];
    const atTemplate = descent(DESCENT.facingTemplate, heap, wide).shot
      .position[2];

    assert.true(overWritten > atTemplate * 1.4);
  });

  test('the camera moves right all the way from the opening to the template', function (assert) {
    const positions = Array.from(
      { length: 71 },
      (_, step) =>
        descent((step / 70) * DESCENT.facingTemplate, heap, wide).shot
          .position[0],
    );
    const sorted = [...positions].sort((first, second) => first - second);

    assert.deepEqual(positions, sorted);
  });

  test('at the end the camera is close to the marked instruction', function (assert) {
    const writing = descent(DESCENT.compileEnd, heap, wide).shot;
    const end = descent(1, heap, wide).shot;

    assert.true(end.position[2] < writing.position[2] * 0.7);
    assert.true(end.target[0] >= heap.template.start);
    assert.true(end.target[0] <= heap.template.start + 3);
  });

  test('the camera does not start to close in before the marker appears', function (assert) {
    const writing = descent(DESCENT.compileEnd, heap, wide).shot;
    const marked = descent(DESCENT.programCounter - 0.01, heap, wide).shot;

    assert.true(Math.abs(marked.position[2] - writing.position[2]) < 0.5);
  });

  test('in a narrow window the camera also ends on the marked instruction', function (assert) {
    const end = descent(1, heap, narrow).shot;

    assert.true(Math.abs(end.target[0] - (heap.template.start + 1.5)) < 0.01);
  });

  test('in a narrow window the camera stands further back from the empty cells', function (assert) {
    const wideShot = descent(DESCENT.closeToWall, heap, wide).shot;
    const narrowShot = descent(DESCENT.closeToWall, heap, narrow).shot;

    assert.true(narrowShot.position[2] > wideShot.position[2]);
  });

  test('in a narrow window the close-up stands further back', function (assert) {
    const wideShot = descent(DESCENT.facingTemplate, heap, wide).shot;
    const narrowShot = descent(DESCENT.facingTemplate, heap, narrow).shot;

    assert.true(narrowShot.position[2] > wideShot.position[2]);
  });

  test('in a narrow window the camera follows the cell being written', function (assert) {
    const early = descent(DESCENT.compileStart + 0.02, heap, narrow).shot
      .target[0];
    const late = descent(DESCENT.compileEnd, heap, narrow).shot.target[0];

    assert.true(late > early + 3);
  });

  test('the high opening shot is the same in any window', function (assert) {
    assert.deepEqual(
      descent(0, heap, narrow).shot,
      descent(0, heap, wide).shot,
    );
  });
});

module('Unit | stage | descent captions', function () {
  test('the captions are in order and do not overlap', function (assert) {
    const overlaps = BEATS.filter(
      (beat, index) => index > 0 && beat.from < (BEATS[index - 1]?.to ?? 0),
    );

    assert.deepEqual(overlaps, []);
  });

  test('only the title can be read at the top of the page', function (assert) {
    assert.true(isTitleReadable(0));
    assert.strictEqual(getReadableBeat(0), -1);
  });

  test('the title cannot be read once it has faded out', function (assert) {
    assert.false(isTitleReadable(TITLE_EXIT));
    assert.false(isTitleReadable(0.5));
  });

  test('each caption can be read in the middle of its time on screen', function (assert) {
    const readable = BEATS.map((beat) =>
      getReadableBeat((beat.from + Math.min(beat.to, 1)) / 2),
    );

    assert.deepEqual(
      readable,
      BEATS.map((_, index) => index),
    );
  });

  test('each caption can be read at the place its Next button brings the scene to', function (assert) {
    const readable = BEATS.map((beat) => getReadableBeat(beat.rest));

    assert.deepEqual(
      readable,
      BEATS.map((_, index) => index),
    );
  });

  test('the template caption rests when all of the template is written', function (assert) {
    const rest = BEATS[4].rest;

    assert.true(rest >= DESCENT.compileEnd);
    assert.strictEqual(
      countCompiledWords(rest, heap),
      heap.template.end - heap.template.start,
    );
  });

  test('the cells of the template are low in the frame', function (assert) {
    const { shot } = descent(DESCENT.facingTemplate, heap, wide);

    // The camera looks at a point well above the bottom row, which puts that row low.
    assert.true(shot.target[1] > 2.4);
  });

  test('the last caption rests at the end of the scene', function (assert) {
    assert.strictEqual(BEATS[5].rest, 1);
  });

  test('a caption cannot be read while it is still fading in', function (assert) {
    const first = BEATS[0];

    assert.strictEqual(getReadableBeat(first.from + BEAT_FADE / 4), -1);
    assert.strictEqual(getReadableBeat(first.from + BEAT_FADE), 0);
  });

  test('no caption can be read in the gap between two captions', function (assert) {
    const gap = (BEATS[0].to + BEATS[1].from) / 2;

    assert.strictEqual(getReadableBeat(gap), -1);
  });

  test('the last caption can still be read at the end of the scene', function (assert) {
    assert.strictEqual(getReadableBeat(1), BEATS.length - 1);
  });
});

module('Unit | stage | cells written', function () {
  test('only the shared routines are written at the start of the descent', function (assert) {
    assert.strictEqual(countCellsWritten('descent', 0, heap), heap.sharedEnd);
  });

  test('the count rises by one for each template cell that is written', function (assert) {
    const middle = (DESCENT.compileStart + DESCENT.compileEnd) / 2;

    assert.strictEqual(
      countCellsWritten('descent', middle, heap),
      heap.sharedEnd + countCompiledWords(middle, heap),
    );
    assert.true(countCellsWritten('descent', middle, heap) > heap.sharedEnd);
  });

  test('every cell is written at the end of the descent', function (assert) {
    assert.strictEqual(
      countCellsWritten('descent', 1, heap),
      heap.template.end,
    );
  });

  test('every cell is written in the resting scene', function (assert) {
    assert.strictEqual(countCellsWritten('idle', 0, heap), heap.template.end);
  });
});

module('Unit | stage | idle', function () {
  test('the whole template is written and nothing is marked', function (assert) {
    const frame = idle(0, heap, wide);

    assert.strictEqual(frame.writeHead, heap.template.end);
    assert.strictEqual(frame.programCounter, null);
    assert.strictEqual(frame.marker, 0);
    assert.strictEqual(frame.labels, 0);
    assert.strictEqual(frame.emptyCells, 0);
  });

  test('scrolling does not move the camera', function (assert) {
    assert.deepEqual(idle(0, heap, wide).shot, idle(0.7, heap, wide).shot);
  });
});
