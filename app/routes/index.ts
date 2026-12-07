import Route from '@ember/routing/route';
import { service } from '@ember/service';

import type IndexController from '#app/controllers/index.ts';
import type SceneStepsService from '#services/scene-steps.ts';
import type StageService from '#services/stage.ts';

/**
 * The landing page has its own scene on the stage, the descent, and the scene
 * has steps.
 *
 * The scene is set here and not by the page as it renders. The instruments
 * render before the page and show the count of cells written, and a tracked
 * value cannot be written after it has been read in the same render.
 *
 * `activate` is used and not `beforeModel`. When one route replaces another,
 * the new route's `beforeModel` runs before the old route's `deactivate`, so a
 * scene set there would be put back to the resting one straight away.
 */
export default class IndexRoute extends Route {
  @service declare stage: StageService;
  @service('scene-steps') declare sceneSteps: SceneStepsService;

  /** The model hook runs again each time `step` in the address changes. */
  queryParams = {
    step: { refreshModel: true },
  };

  model(params: { step?: string | null }): void {
    this.sceneSteps.goTo(params.step);
  }

  activate(): void {
    this.stage.direct('descent');
  }

  /** The chapter pages have no scene of their own yet. They show the stage at rest. */
  deactivate(): void {
    this.sceneSteps.leave();
    this.stage.direct('idle');
  }

  /** Coming back to the page starts the scene from the beginning. */
  resetController(controller: IndexController, isExiting: boolean): void {
    if (isExiting) controller.step = null;
  }
}
