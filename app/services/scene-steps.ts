import Service, { service } from '@ember/service';

import {
  getRestOfStep,
  getStepNumberAt,
  parseStepNumber,
} from '#app/stage/steps.ts';
import {
  getScrollTopForProgress,
  scrollWithinScene,
  stopScrolling,
} from '#utils/scroll.ts';

import type RouterService from '@ember/routing/router-service';
import type StageService from '#services/stage.ts';

/**
 * A scene is laid out to be stepped through only when the page has JavaScript
 * and the visitor has not asked for reduced motion. Otherwise it is an ordinary
 * document. `index.html` sets `data-js`, and the styles use the same two tests.
 */
function isStaged(): boolean {
  return (
    !import.meta.env.SSR &&
    'js' in document.documentElement.dataset &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Moves a scene between its steps, and keeps the `step` in the address and the
 * scroll position in agreement.
 *
 * The address leads. A route with a scene has a `step` query parameter, and
 * calls `goTo` from its model hook whenever that changes. The buttons in the
 * instruments are links that change it.
 *
 * When the visitor scrolls by hand instead, the page calls `follow`, and the
 * address is changed to the step they have reached. That makes any address a
 * link to the step on screen.
 *
 * Without JavaScript or with reduced motion a scene is an ordinary document,
 * and none of this is done.
 */
export default class SceneStepsService extends Service {
  @service declare router: RouterService;
  @service declare stage: StageService;

  /** True while this service is scrolling the page to a step. */
  #isMoving = false;

  /** A step that was asked for before the page was in the document. */
  #pending = 0;

  /** The step the scroll position was at when `follow` last looked. */
  #reached = 0;

  /** The number of steps in the scene being shown. */
  get count(): number {
    return this.stage.steps.length;
  }

  /** The number of the step in the address, or 0 when it has none. */
  get current(): number {
    return parseStepNumber(
      this.router.currentRoute?.queryParams['step'],
      this.stage.steps,
    );
  }

  /** Scrolls to a step, slowly, so that the scene plays on the way. */
  goTo(value: unknown): void {
    if (!isStaged()) return;

    const track = document.querySelector('[data-scene]');

    // The page is not in the document yet. It calls `arrive` when it is.
    if (!(track instanceof HTMLElement)) {
      this.#pending = Number(value) || 0;

      return;
    }

    const { steps, input } = this.stage;
    const number = parseStepNumber(value, steps);

    // The address was changed by `follow`, and the scene is already at this step.
    if (!this.#isMoving && getStepNumberAt(steps, input.progress) === number)
      return;

    this.#isMoving = true;

    scrollWithinScene(
      track,
      getScrollTopForProgress(track, getRestOfStep(steps, number)),
      (wasInterrupted) => {
        this.#isMoving = false;

        // The visitor took over part of the way there. The address must say where they are.
        if (wasInterrupted) this.showInAddress(this.#reached);
      },
    );
  }

  /**
   * Called by a page when its scene's track is in the document. If the address
   * it was opened with has a step, the page starts at that step.
   */
  arrive(track: HTMLElement): void {
    const number = parseStepNumber(this.#pending, this.stage.steps);

    this.#pending = 0;
    this.#reached = number;

    if (number === 0 || !isStaged()) return;

    window.scrollTo({
      top: getScrollTopForProgress(
        track,
        getRestOfStep(this.stage.steps, number),
      ),
      behavior: 'instant',
    });
  }

  /** Called by a page with its scene's progress, each time that changes. */
  follow(progress: number): void {
    const number = getStepNumberAt(this.stage.steps, progress);
    if (number === this.#reached) return;

    this.#reached = number;

    // While this service is scrolling, the address already says where the scene is going.
    if (!this.#isMoving && isStaged()) this.showInAddress(number);
  }

  /** Called by a route when its page is left. */
  leave(): void {
    stopScrolling();
    this.#isMoving = false;
    this.#pending = 0;
    this.#reached = 0;
  }

  private showInAddress(number: number): void {
    if (number === this.current) return;

    // This replaces the entry in the history. Scrolling by hand adds none.
    this.router.replaceWith({ queryParams: { step: number || null } });
  }
}

declare module '@ember/service' {
  interface Registry {
    'scene-steps': SceneStepsService;
  }
}
