import Modifier from 'ember-modifier';

interface FlashOnChangeSignature {
  Element: HTMLElement;
  Args: {
    Positional: [value: unknown, group: unknown];
  };
}

/**
 * Flashes an element when the value it shows changes: it turns light, with a
 * glow, and cools back to its own colour.
 *
 * A change of `group` at the same time does not flash. The heap counter passes
 * the scene as the group, so the count flashes when the machine writes a cell
 * and not when the visitor goes to another page.
 *
 * With reduced motion there is no flash.
 */
export default class FlashOnChange extends Modifier<FlashOnChangeSignature> {
  private previous: { value: unknown; group: unknown } | null = null;

  modify(
    element: HTMLElement,
    [value, group]: FlashOnChangeSignature['Args']['Positional'],
  ): void {
    const { previous } = this;
    this.previous = { value, group };

    if (!previous || previous.group !== group || previous.value === value)
      return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // The keyframe has no end state, so the element returns to the colour its styles give it.
    element.animate(
      [
        {
          offset: 0,
          color: 'var(--ink)',
          textShadow: '0 0 0.9em var(--ember)',
        },
      ],
      { duration: 650, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
    );
  }
}
