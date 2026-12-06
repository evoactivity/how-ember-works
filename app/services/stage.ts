import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';

import { StageClock } from '#app/stage/clock.ts';
import { countCellsWritten, STEPS } from '#app/stage/directors/index.ts';
import { heap } from '#app/stage/program.ts';

import type { DirectorName } from '#app/stage/directors/index.ts';
import type { StageInput } from '#app/stage/engine.ts';
import type { SceneStep } from '#app/stage/steps.ts';

export type StageStatus = 'off' | 'loading' | 'running' | 'unavailable';

/**
 * The link between the pages and the 3D stage behind them. A route says which
 * scene its page has, the page says how far it has scrolled, and the stage
 * draws it.
 */
export default class StageService extends Service {
  @tracked status: StageStatus = 'off';

  /**
   * The number of heap cells that are written in the scene as it is now. The
   * counter in the corner of the window shows it.
   */
  @tracked cellsWritten = countCellsWritten('idle', 0, heap);

  /** The scene being shown. The same as `input.director`, but tracked, for templates. */
  @tracked scene: DirectorName = 'idle';

  /** The time the scene's own motion runs on. The debug menu stops and steps it. */
  readonly clock = new StageClock();

  /** Read by the engine once per frame, so it is a plain object and not tracked. */
  readonly input: StageInput = {
    director: 'idle',
    progress: 0,
    reducedMotion: false,
  };

  /**
   * A copy of `cellsWritten` that is not tracked. `direct` compares against it,
   * so that calling `direct` never reads the tracked one.
   */
  #lastCellsWritten = this.cellsWritten;

  /** The steps of the scene being shown. `services/scene-steps.ts` moves between them. */
  get steps(): readonly SceneStep[] {
    return STEPS[this.scene];
  }

  direct(director: DirectorName, progress = 0): void {
    if (director !== this.input.director) this.scene = director;

    this.input.director = director;
    this.input.progress = progress;

    const cellsWritten = countCellsWritten(director, progress, heap);

    // Most scroll positions leave the count as it was, and writing it would render again.
    if (cellsWritten !== this.#lastCellsWritten) {
      this.#lastCellsWritten = cellsWritten;
      this.cellsWritten = cellsWritten;
    }
  }
}

declare module '@ember/service' {
  interface Registry {
    stage: StageService;
  }
}
