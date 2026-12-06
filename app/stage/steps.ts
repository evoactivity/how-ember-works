/**
 * A scene can be divided into steps, one for each of its captions. The
 * address says which step is wanted, for example `?step=3`, and the buttons in
 * the instruments are links to the step before and the step after.
 */
export interface SceneStep {
  /** The progress at which the step begins, which is when its caption starts to appear. */
  from: number;
  /** The progress at which the step rests: its caption is fully visible and the camera has finished its move. */
  rest: number;
}

/**
 * The number of the step a scene is at. Steps are numbered from 1, as the
 * captions are, and 0 is the start of the scene, before its first step.
 */
export function getStepNumberAt(
  steps: readonly SceneStep[],
  progress: number,
): number {
  return steps.findLastIndex((step) => progress >= step.from) + 1;
}

/** The progress at which a numbered step rests. Step 0 rests at the start of the scene. */
export function getRestOfStep(
  steps: readonly SceneStep[],
  number: number,
): number {
  return steps[number - 1]?.rest ?? 0;
}

/** Turns the `step` of an address into the number of a step the scene has. Anything else is 0. */
export function parseStepNumber(
  value: unknown,
  steps: readonly SceneStep[],
): number {
  const number = Number(value);

  return Number.isInteger(number) && number > 0
    ? Math.min(number, steps.length)
    : 0;
}
