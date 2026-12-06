import { BEATS, descent } from './descent.ts';
import { idle } from './idle.ts';

import type { Heap } from '../heap.ts';
import type { SceneStep } from '../steps.ts';
import type { Director } from './types.ts';

export const DIRECTORS = { descent, idle } satisfies Record<string, Director>;

export type DirectorName = keyof typeof DIRECTORS;

/** The steps of each scene. A scene with none has no Previous and Next buttons. */
export const STEPS: Record<DirectorName, readonly SceneStep[]> = {
  descent: BEATS,
  idle: [],
};

/**
 * The number of heap cells that are written at a point in a scene: every cell
 * of the shared routines, and the template's cells below the write head.
 */
export function countCellsWritten(
  director: DirectorName,
  progress: number,
  heap: Heap,
): number {
  const { writeHead } = DIRECTORS[director](progress, heap, { aspect: 1 });

  return heap.sharedEnd + Math.floor(writeHead) - heap.template.start;
}
