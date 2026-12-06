/**
 * Moving the window's scroll position over a chosen length of time.
 *
 * The browser's own smooth scrolling takes about the same short time for any
 * distance. A scene that is driven by the scroll position would rush through a
 * long step, so the buttons that move through a scene use this.
 */

/** How long a move takes for each unit of a scene's progress, in milliseconds. */
const MILLISECONDS_PER_SCENE = 9000;
const SHORTEST = 1200;
const LONGEST = 3200;

/** Stops the move that is under way, if there is one. */
let stopCurrent: ((wasInterrupted: boolean | null) => void) | null = null;

/**
 * Where the window must be scrolled to for a scene to be at `progress`, from 0
 * when the top of its track is at the top of the window to 1 when its bottom is
 * at the bottom of the window.
 */
export function getScrollTopForProgress(
  track: HTMLElement,
  progress: number,
): number {
  const bounds = track.getBoundingClientRect();

  return (
    bounds.top +
    window.scrollY +
    progress * (bounds.height - window.innerHeight)
  );
}

/** How long a move across a part of a scene takes, in milliseconds. */
export function getScrollDuration(progressDistance: number): number {
  return Math.min(
    Math.max(Math.abs(progressDistance) * MILLISECONDS_PER_SCENE, SHORTEST),
    LONGEST,
  );
}

/**
 * Scrolls the window to `top`, taking a time that suits how much of the scene
 * in `track` lies between here and there. `onEnd` is called when the move
 * ends, with true if the visitor cut it short.
 */
export function scrollWithinScene(
  track: HTMLElement,
  top: number,
  onEnd?: (wasInterrupted: boolean) => void,
): void {
  const length =
    getScrollTopForProgress(track, 1) - getScrollTopForProgress(track, 0);

  scrollSmoothlyTo(
    top,
    getScrollDuration((top - window.scrollY) / length),
    onEnd,
  );
}

/** Stops the move that is under way, if there is one, without telling its caller. */
export function stopScrolling(): void {
  stopCurrent?.(null);
}

/** Slow at both ends and fastest in the middle. */
export function easeInOut(amount: number): number {
  return amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2;
}

/**
 * Scrolls the window to `top` over `duration` milliseconds. The move stops at
 * once if the visitor scrolls, touches the page or presses a key, so that they
 * are never fighting it. With reduced motion it jumps.
 *
 * A press inside an element marked `data-scroll-control` does not stop the
 * move. Those are the buttons that start moves, and pressing one again is how
 * the visitor asks for the next move.
 */
export function scrollSmoothlyTo(
  top: number,
  duration: number,
  onEnd?: (wasInterrupted: boolean) => void,
): void {
  stopCurrent?.(null);

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top, behavior: 'instant' });
    onEnd?.(false);

    return;
  }

  const from = window.scrollY;
  const startedAt = performance.now();
  const interruptions = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  let frame = 0;

  // `wasInterrupted` is null when another move replaces this one, and its caller is not told.
  const stop = (wasInterrupted: boolean | null): void => {
    cancelAnimationFrame(frame);
    for (const name of interruptions)
      window.removeEventListener(name, interrupt);
    stopCurrent = null;
    if (wasInterrupted !== null) onEnd?.(wasInterrupted);
  };

  const interrupt = (event: Event): void => {
    if (
      event.target instanceof Element &&
      event.target.closest('[data-scroll-control]')
    )
      return;

    stop(true);
  };

  const step = (now: number): void => {
    const amount = Math.min((now - startedAt) / duration, 1);

    window.scrollTo({
      top: from + (top - from) * easeInOut(amount),
      behavior: 'instant',
    });

    if (amount < 1) frame = requestAnimationFrame(step);
    else stop(false);
  };

  for (const name of interruptions)
    window.addEventListener(name, interrupt, { passive: true });

  stopCurrent = stop;
  frame = requestAnimationFrame(step);
}
