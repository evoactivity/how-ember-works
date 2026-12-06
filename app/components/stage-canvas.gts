import Component from '@glimmer/component';
import { service } from '@ember/service';
import { isTesting } from '@embroider/macros';
import { modifier } from 'ember-modifier';

import { heap } from '#app/stage/program.ts';

import styles from './stage-canvas.module.css';

import type StageService from '#services/stage.ts';

/**
 * The 3D stage behind every page. It stays in place when the route changes,
 * so moving between pages moves the camera and does not reload the scene.
 */
export default class StageCanvas extends Component {
  @service declare stage: StageService;

  start = modifier((canvas: HTMLCanvasElement) => {
    // The prerender has no WebGL, and the tests do not need the scene.
    if (import.meta.env.SSR || isTesting()) return;

    const { stage } = this;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyReducedMotion = (): void => {
      stage.input.reducedMotion = reducedMotion.matches;
    };

    let engine: { dispose(): void } | undefined;
    let isDestroyed = false;

    applyReducedMotion();
    reducedMotion.addEventListener('change', applyReducedMotion);

    void (async () => {
      // Wait for the first paint, so the text appears before the scene's code is requested.
      await new Promise((done) => requestAnimationFrame(done));
      if (isDestroyed) return;

      stage.status = 'loading';

      try {
        const { Engine } = await import('#app/stage/engine.ts');
        const created = await Engine.create(
          canvas,
          stage.input,
          heap,
          stage.clock,
        );

        if (isDestroyed) {
          created.dispose();
          return;
        }

        engine = created;
        stage.status = 'running';
      } catch (error) {
        // Most often the browser or the device cannot create a WebGL context.
        console.warn('The 3D stage could not start.', error);
        stage.status = 'unavailable';
      }
    })();

    return () => {
      isDestroyed = true;
      reducedMotion.removeEventListener('change', applyReducedMotion);
      engine?.dispose();
    };
  });

  <template>
    <div
      class={{styles.stage}}
      data-status={{this.stage.status}}
      aria-hidden="true"
    >
      <canvas class={{styles.canvas}} {{this.start}}></canvas>
      <div class={{styles.vignette}}></div>
    </div>
  </template>
}
