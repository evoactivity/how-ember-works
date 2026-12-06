import { getShotAt, type Keyframe } from '../camera-path.ts';
import { CELL_HEIGHT } from '../heap.ts';
import { progressBetween, smoothstep } from '../math.ts';

import {
  getNarrowness,
  getNarrowWindowDistance,
  type Director,
  type View,
} from './types.ts';

import type { Shot } from '../camera-path.ts';
import type { Heap } from '../heap.ts';

/**
 * The landing scene. The camera starts high above the base of the heap wall and
 * descends. It pushes in close to the empty cells and travels down them to the
 * lit row, pulls back until written cells cross the whole frame, and then moves
 * fast to the right, to the place where the first template is compiled.
 *
 * These are the moments in the scroll that the page's text is timed against.
 */
export const DESCENT = {
  /** The camera turns to face the wall and starts to push in towards it. */
  pushIn: 0.27,
  /** The camera is close to the wall, in front of empty cells. */
  closeToWall: 0.34,
  /** The camera reaches the lit row at the base of the wall, and starts to pull back. */
  arrival: 0.46,
  /** The camera is far enough back to show a run of the written cells and their values. */
  pulledBack: 0.54,
  /** The camera starts its fast move to the right, along the written cells. */
  leavesWrittenCells: 0.6,
  /** The camera is square on to the cells where the template will be written. */
  facingTemplate: 0.7,
  compileStart: 0.73,
  compileEnd: 0.87,
  /** The marker for the next instruction appears. */
  programCounter: 0.93,
} as const;

/**
 * When each caption of the landing page is on screen, as a range of the
 * scene's progress. They are timed against the moments above.
 *
 * `rest` is where the Next button in the instruments brings the scene to. The
 * caption is fully visible there and the camera has finished its move.
 */
export const BEATS = [
  { from: 0.07, to: 0.175, rest: 0.12 },
  { from: 0.195, to: 0.3, rest: 0.245 },
  { from: 0.32, to: 0.44, rest: 0.38 },
  { from: 0.47, to: 0.65, rest: 0.56 },
  // Just after the last cell of the template is written.
  { from: 0.69, to: 0.915, rest: 0.88 },
  // The last caption stays until the scene is left.
  { from: 0.935, to: 2, rest: 1 },
] as const;

/** The part of the scene's progress the marker takes to fade in or out. */
export const MARKER_FADE = 0.035;

/** The part of the scene's progress a caption takes to fade in or out. */
export const BEAT_FADE = 0.02;

/** The title has faded out completely by this point. */
export const TITLE_EXIT = 0.055;

/**
 * The caption that is on screen and clear enough to read, as an index into
 * `BEATS`, or -1 when none is. Only this caption can be selected with the
 * pointer. The others are in the same place but invisible, and would otherwise
 * be in the way.
 */
export function getReadableBeat(progress: number): number {
  return BEATS.findIndex(
    (beat) =>
      progress >= beat.from + BEAT_FADE / 2 &&
      progress <= beat.to - BEAT_FADE / 2,
  );
}

/** True while the title is clear enough to read. */
export function isTitleReadable(progress: number): boolean {
  return progress < TITLE_EXIT / 2;
}

function getKeyframes(heap: Heap): Keyframe[] {
  const { template } = heap;
  const centre = (template.start + template.end) / 2;
  const row = CELL_HEIGHT;

  return [
    // High above the base and close to the wall, looking almost straight down its face.
    { at: 0, position: [150, 200, 16], target: [150, 0, 1], fov: 44 },
    { at: 0.16, position: [185, 122, 22], target: [185, 0, 0], fov: 44 },
    // The camera keeps moving right as it descends, so that the fast move at
    // the base has less distance to cover. It reaches the base well inside the
    // written cells.
    {
      at: DESCENT.pushIn,
      position: [245, 52, 19],
      target: [247, 16, 0],
      fov: 43,
    },
    // Close to the wall in front of empty cells, some way above the lit row.
    {
      at: DESCENT.closeToWall,
      position: [282, row * 36, 5.5],
      target: [282.5, row * 29, 0],
      fov: 42,
    },
    // At the same distance, just above the lit row.
    {
      at: DESCENT.arrival,
      position: [288, row * 8.5, 5.5],
      target: [288.5, row * 4, 0],
      fov: 42,
    },
    // Much further back, about twice as far as the close-up on the template.
    // Written cells cross the whole width of the frame. From this distance the
    // move to the right that follows passes fewer cells across the frame.
    {
      at: DESCENT.pulledBack,
      position: [294, row * 8, 21],
      target: [293, row * 8, 0],
      fov: 40,
    },
    // The fast move to the right along the written cells starts here. It ends
    // at the next keyframe, shortly before the template starts to be written.
    {
      at: DESCENT.leavesWrittenCells,
      position: [298, row * 7, 20],
      target: [297.5, row * 7, 0],
      fov: 38,
    },
    // Square on to the cells the template is written into. The camera looks
    // above them, which puts them low in the frame and clear of the caption.
    {
      at: DESCENT.facingTemplate,
      position: [centre, row * 5.6, 13.6],
      target: [centre, row * 6.2, 0],
      fov: 36,
    },
    {
      at: DESCENT.compileEnd,
      position: [centre + 0.3, row * 5.2, 13.2],
      target: [centre, row * 6, 0],
      fov: 36,
    },
    // Held until the marker appears on the first instruction.
    {
      at: DESCENT.programCounter - 0.01,
      position: [centre, row * 5.1, 13],
      target: [centre - 0.3, row * 5.9, 0],
      fov: 36,
    },
    // Close on the marked instruction, which is the first cells of the template.
    {
      at: 1,
      position: [template.start + 2, row * 3.6, 7.5],
      target: [template.start + 1.5, row * 3.4, 0],
      fov: 36,
    },
  ];
}

export const descent: Director = (progress, heap, view) => {
  const { template } = heap;
  const compiled = smoothstep(
    progressBetween(progress, DESCENT.compileStart, DESCENT.compileEnd),
  );
  const writeHead = template.start + (template.end - template.start) * compiled;

  return {
    shot: fitToWindow(
      getShotAt(getKeyframes(heap), progress),
      progress,
      writeHead,
      heap,
      view,
    ),
    writeHead,
    programCounter: progress >= DESCENT.programCounter ? template.start : null,
    // The marker fades in over a short stretch of the scroll, and out the same way.
    marker: smoothstep(
      progressBetween(
        progress,
        DESCENT.programCounter,
        DESCENT.programCounter + MARKER_FADE,
      ),
    ),
    labels: progressBetween(
      progress,
      DESCENT.arrival - 0.04,
      DESCENT.arrival + 0.04,
    ),
    // The zeros brighten as the camera pushes in to the empty cells. They fade
    // again as the lit row comes into the frame, so that the written values
    // are the brightest thing in it.
    emptyCells: Math.min(
      smoothstep(
        progressBetween(progress, DESCENT.pushIn, DESCENT.closeToWall),
      ),
      1 -
        smoothstep(
          progressBetween(
            progress,
            DESCENT.arrival - 0.05,
            DESCENT.arrival + 0.01,
          ),
        ),
    ),
  };
};

/**
 * The path is composed for a wide window. In a narrow one the close-ups stand
 * further back, and the camera follows the cell being written, because the whole
 * template no longer fits across the frame.
 */
function fitToWindow(
  shot: Shot,
  progress: number,
  writeHead: number,
  heap: Heap,
  view: View,
): Shot {
  // Every shot from the push in onwards is a close-up.
  const near = progressBetween(progress, DESCENT.pushIn, DESCENT.closeToWall);
  const atBase = progressBetween(
    progress,
    DESCENT.arrival,
    DESCENT.facingTemplate,
  );
  const distance = 1 + (getNarrowWindowDistance(view) - 1) * near;
  const follow =
    getNarrowness(view) * progressBetween(progress, 0.66, DESCENT.compileStart);
  // At the end the camera rests on the first instruction, which is the one marked.
  const focus =
    progress >= DESCENT.programCounter
      ? heap.template.start + 1.5
      : writeHead - 0.8;
  const shift = (focus - shot.target[0]) * follow;
  // The text is taller in a narrow window, so the camera looks higher to move the row down the frame.
  const lift = getNarrowness(view) * atBase * 1.5;

  return {
    position: [
      shot.target[0] + (shot.position[0] - shot.target[0]) * distance + shift,
      shot.target[1] + (shot.position[1] - shot.target[1]) * distance + lift,
      shot.target[2] + (shot.position[2] - shot.target[2]) * distance,
    ],
    target: [shot.target[0] + shift, shot.target[1] + lift, shot.target[2]],
    fov: shot.fov,
  };
}

/** The number of template cells that have been written at a point in the scene. */
export function countCompiledWords(progress: number, heap: Heap): number {
  return (
    Math.floor(descent(progress, heap, { aspect: 1 }).writeHead) -
    heap.template.start
  );
}

/** The height of the camera above the base of the wall, in world units. */
export function getCameraHeight(progress: number, heap: Heap): number {
  return getShotAt(getKeyframes(heap), progress).position[1];
}
