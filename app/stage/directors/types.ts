import type { Shot } from '../camera-path.ts';
import type { Heap } from '../heap.ts';

/** Everything the stage needs to draw one frame of a scene. */
export interface StageFrame {
  shot: Shot;
  /**
   * Template cells below this address are written. The cells nearest below it glow
   * hottest, like metal that has just been struck.
   */
  writeHead: number;
  /** The address of the instruction the machine is about to run, or null when there is no marker. */
  programCounter: number | null;
  /** From 0 to 1. How visible the marker on that instruction is, so that it can fade in and out. */
  marker: number;
  /** From 0 to 1. How visible the names above each region of the heap are. */
  labels: number;
  /**
   * From 0 to 1. How bright the zeros in the empty cells are. They are faint
   * unless a scene is showing the empty cells themselves.
   */
  emptyCells: number;
}

/** What a director needs to know about the window the scene is drawn in. */
export interface View {
  /** Width divided by height. */
  aspect: number;
}

/**
 * A director decides what the stage shows for one route. It is a pure function of
 * the scroll progress, so scrolling backwards replays the scene in reverse.
 */
export type Director = (progress: number, heap: Heap, view: View) => StageFrame;

/** The camera paths are composed for a window of this shape. */
export const COMPOSED_ASPECT = 1.6;

/**
 * How much further back the camera stands in a narrow window, so that a
 * close-up still shows a useful number of cells.
 */
export function getNarrowWindowDistance(view: View): number {
  return Math.min(Math.max(COMPOSED_ASPECT / view.aspect, 1) ** 0.75, 1.9);
}

/** From 0 in a wide window to 1 in a window as narrow as a phone held upright. */
export function getNarrowness(view: View): number {
  return Math.min(Math.max((1.25 - view.aspect) / 0.65, 0), 1);
}
