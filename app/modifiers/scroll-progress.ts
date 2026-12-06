import { modifier } from 'ember-modifier';

import { clamp, damp } from '#app/stage/math.ts';

/** A higher number follows the scroll position more tightly. */
const FOLLOW_RATE = 9;

/**
 * Reports how far the page has scrolled through an element, from 0 when the
 * element's top reaches the top of the window to 1 when its bottom reaches the
 * bottom of the window.
 *
 * The page scrolls natively. Only the reported value is eased, so that the
 * scene it drives moves smoothly between the steps of a mouse wheel.
 *
 * The value is also written to the element as `--progress` for CSS to use.
 */
export default modifier(
  (
    element: HTMLElement,
    [onProgress]: [(progress: number, element: HTMLElement) => void],
  ) => {
    if (import.meta.env.SSR) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let target = 0;
    let current = -1;
    let frame = 0;
    let lastTick = 0;

    const tick = (now: number): void => {
      const delta = lastTick === 0 ? 0 : Math.min((now - lastTick) / 1000, 0.1);
      const isFirst = current < 0;

      frame = 0;
      lastTick = now;
      current =
        isFirst || reducedMotion.matches
          ? target
          : damp(current, target, FOLLOW_RATE, delta);
      if (Math.abs(target - current) < 0.0002) current = target;

      element.style.setProperty('--progress', current.toFixed(4));
      onProgress(current, element);

      if (current === target) lastTick = 0;
      else schedule();
    };

    const schedule = (): void => {
      frame ||= requestAnimationFrame(tick);
    };

    const measure = (): void => {
      const bounds = element.getBoundingClientRect();
      const distance = bounds.height - window.innerHeight;

      target = distance > 0 ? clamp(-bounds.top / distance) : 0;
      schedule();
    };

    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    measure();

    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(frame);
    };
  },
);
