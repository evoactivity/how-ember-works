import { CELL_HEIGHT } from '../heap.ts';

import { getNarrowness, type Director } from './types.ts';

/**
 * The backdrop for pages that have no scene of their own yet. The camera rests
 * low beside the compiled template and looks along the base of the wall.
 */
export const idle: Director = (_progress, heap, view) => {
  const { template } = heap;
  // In a narrow window the camera turns further towards the wall, to keep the lit cells in frame.
  const turn = getNarrowness(view) * 14;

  return {
    shot: {
      position: [
        template.start - 9 + turn * 0.5,
        CELL_HEIGHT * 4.5,
        8 + turn * 0.35,
      ],
      target: [template.end + 14 - turn, CELL_HEIGHT * 2, 0],
      fov: 40,
    },
    writeHead: template.end,
    programCounter: null,
    marker: 0,
    labels: 0,
    emptyCells: 0,
  };
};
