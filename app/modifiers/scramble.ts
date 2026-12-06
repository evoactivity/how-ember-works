import { modifier } from 'ember-modifier';

import { scrambleText } from '#utils/scramble.ts';

/**
 * Makes the copy of a word that an element draws with `::after` show other
 * characters until each letter settles. It is for the lines of the landing
 * page's title, whose copy is dark text on a box that wipes across the line.
 *
 * The word is in `data-text` and is never changed. What the copy shows is put
 * in the custom property `--shown`, which the styles use when it is set.
 *
 * The time is read from the animation of the box itself, so the letters stay in
 * step with it however late this runs, and stop when it is paused. With
 * reduced motion there is no box and nothing is done.
 */
export default modifier((line: HTMLElement) => {
  if (import.meta.env.SSR) return;

  const text = line.dataset['text'] ?? '';
  const wipe = line
    .getAnimations({ subtree: true })
    .find(
      (animation) =>
        animation.effect instanceof KeyframeEffect &&
        animation.effect.pseudoElement === '::after',
    );

  if (!wipe?.effect) return;

  const delay = wipe.effect.getTiming().delay ?? 0;
  let frame = 0;

  const show = (): void => {
    if (wipe.playState === 'finished' || wipe.playState === 'idle') {
      line.style.removeProperty('--shown');

      return;
    }

    const elapsed = Number(wipe.currentTime ?? 0) - delay;

    // The characters are all letters and digits, so the string needs no escaping.
    line.style.setProperty('--shown', `"${scrambleText(text, elapsed)}"`);
    frame = requestAnimationFrame(show);
  };

  show();

  return () => {
    cancelAnimationFrame(frame);
    line.style.removeProperty('--shown');
  };
});
