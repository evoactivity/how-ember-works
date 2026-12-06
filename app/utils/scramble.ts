/**
 * Text that shows other characters in place of its letters and then settles
 * on the right ones, the first letter first and each of the rest a little
 * later. The title of the landing page does this as it arrives.
 */

/** The characters a letter shows before it settles. */
const CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** When the first letter settles, in milliseconds from the start. */
export const FIRST_SETTLES_AT = 260;
/** How long after one letter settles the next one does. */
export const SETTLE_STAGGER = 60;
/** How long a letter shows one character before it changes to another. */
export const CHANGE_EVERY = 45;

/** When the letter at `index` settles, in milliseconds from the start. */
export function getSettleTime(index: number): number {
  return FIRST_SETTLES_AT + index * SETTLE_STAGGER;
}

/**
 * A character that looks random. The same letter at the same moment always
 * gets the same one, so a frozen frame can be looked at and tested.
 */
function pickCharacter(index: number, tick: number): string {
  // Two large odd numbers mix the bits of the position and the moment.
  const mixed = Math.imul(index + 1, 2654435761) ^ Math.imul(tick + 1, 40503);

  return CHARACTERS.charAt(Math.abs(mixed) % CHARACTERS.length);
}

/** `text` as it looks `elapsed` milliseconds after the start. Spaces are never replaced. */
export function scrambleText(text: string, elapsed: number): string {
  const tick = Math.floor(elapsed / CHANGE_EVERY);

  return [...text]
    .map((letter, index) =>
      letter === ' ' || elapsed >= getSettleTime(index)
        ? letter
        : pickCharacter(index, tick),
    )
    .join('');
}
