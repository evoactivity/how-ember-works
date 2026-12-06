import { clamp, lerp, type Vector } from './math.ts';

/** Where the camera is, what it looks at, and its vertical field of view in degrees. */
export interface Shot {
  position: Vector;
  target: Vector;
  fov: number;
}

/** A shot the camera passes through when the scene's progress reaches `at`. */
export interface Keyframe extends Shot {
  at: number;
}

/**
 * The shot at a point along a list of keyframes.
 *
 * Each coordinate follows a smooth curve through its keyframe values that never
 * goes beyond them. A curve that overshoots would, for example, dip the camera
 * below a keyframe at the bottom of a long drop and then lift it back up.
 */
export function getShotAt(
  keyframes: readonly Keyframe[],
  progress: number,
): Shot {
  const first = keyframes[0];
  const last = keyframes.at(-1);
  if (!first || !last)
    throw new Error('A camera path needs at least one keyframe.');

  const limited = clamp(progress, first.at, last.at);
  const index = Math.min(
    Math.max(
      0,
      keyframes.findLastIndex((keyframe) => keyframe.at <= limited),
    ),
    Math.max(0, keyframes.length - 2),
  );

  const from = keyframes[index] ?? first;
  const to = keyframes[index + 1] ?? from;
  const amount =
    to.at === from.at ? 0 : (limited - from.at) / (to.at - from.at);

  const interpolate = (read: (keyframe: Keyframe) => number): number =>
    hermite(
      read(from),
      read(to),
      getSlope(keyframes, index, read) * (to.at - from.at),
      getSlope(keyframes, index + 1, read) * (to.at - from.at),
      amount,
    );

  return {
    position: [
      interpolate((keyframe) => keyframe.position[0]),
      interpolate((keyframe) => keyframe.position[1]),
      interpolate((keyframe) => keyframe.position[2]),
    ],
    target: [
      interpolate((keyframe) => keyframe.target[0]),
      interpolate((keyframe) => keyframe.target[1]),
      interpolate((keyframe) => keyframe.target[2]),
    ],
    fov: lerp(from.fov, to.fov, amount),
  };
}

/**
 * The slope of one coordinate at a keyframe, chosen so that the curve stays
 * between neighbouring values (the Fritsch-Butland rule). The camera is at rest
 * at both ends of the path and wherever a coordinate turns around.
 */
function getSlope(
  keyframes: readonly Keyframe[],
  index: number,
  read: (keyframe: Keyframe) => number,
): number {
  const before = keyframes[index - 1];
  const here = keyframes[index];
  const after = keyframes[index + 1];
  if (!before || !here || !after) return 0;

  const spanBefore = here.at - before.at;
  const spanAfter = after.at - here.at;
  const slopeBefore = (read(here) - read(before)) / spanBefore;
  const slopeAfter = (read(after) - read(here)) / spanAfter;
  if (slopeBefore * slopeAfter <= 0) return 0;

  const weightBefore = 2 * spanAfter + spanBefore;
  const weightAfter = spanAfter + 2 * spanBefore;

  return (
    (weightBefore + weightAfter) /
    (weightBefore / slopeBefore + weightAfter / slopeAfter)
  );
}

/** A cubic curve from one value to another with a given slope at each end. */
function hermite(
  from: number,
  to: number,
  slopeFrom: number,
  slopeTo: number,
  amount: number,
): number {
  const squared = amount * amount;
  const cubed = squared * amount;

  return (
    (2 * cubed - 3 * squared + 1) * from +
    (cubed - 2 * squared + amount) * slopeFrom +
    (-2 * cubed + 3 * squared) * to +
    (cubed - squared) * slopeTo
  );
}
