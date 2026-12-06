export type Vector = readonly [x: number, y: number, z: number];

export function clamp(value: number, low = 0, high = 1): number {
  return Math.min(high, Math.max(low, value));
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** How far `value` is through the range from `start` to `end`, limited to 0 and 1. */
export function progressBetween(
  value: number,
  start: number,
  end: number,
): number {
  return clamp((value - start) / (end - start));
}

export function smoothstep(amount: number): number {
  const limited = clamp(amount);
  return limited * limited * (3 - 2 * limited);
}

/**
 * Moves `current` towards `target` by a fraction that does not depend on the frame rate.
 * A higher `rate` arrives sooner.
 */
export function damp(
  current: number,
  target: number,
  rate: number,
  deltaSeconds: number,
): number {
  return lerp(current, target, 1 - Math.exp(-rate * deltaSeconds));
}
