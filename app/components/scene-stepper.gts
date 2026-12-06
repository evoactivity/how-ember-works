import Component from '@glimmer/component';
import { hash } from '@ember/helper';
import { LinkTo } from '@ember/routing';
import { service } from '@ember/service';

import styles from './scene-stepper.module.css';

import type SceneStepsService from '#services/scene-steps.ts';

/**
 * The links in the instruments that move a scene from one caption to the next.
 * Before the first caption there is one, Begin. After that there are Previous
 * and Next.
 *
 * Each is a link to the page it is on with a different `step` in the address.
 * The route scrolls the scene to that step. A page whose scene has no steps
 * shows nothing here.
 */
export default class SceneStepper extends Component {
  @service('scene-steps') declare sceneSteps: SceneStepsService;

  get hasSteps(): boolean {
    return this.sceneSteps.count > 0;
  }

  get hasBegun(): boolean {
    return this.sceneSteps.current > 0;
  }

  get hasNext(): boolean {
    return this.sceneSteps.current < this.sceneSteps.count;
  }

  /** Step 0 is the start of the scene, which is the address with no `step`. */
  get previous(): number | null {
    return this.sceneSteps.current - 1 || null;
  }

  get next(): number {
    return this.sceneSteps.current + 1;
  }

  <template>
    {{#if this.hasSteps}}
      {{! A press in here does not stop a move that is under way. See utils/scroll.ts. }}
      <div class={{styles.stepper}} data-scene-stepper data-scroll-control>
        {{#if this.hasBegun}}
          <LinkTo @query={{hash step=this.previous}} class={{styles.button}}>
            <span aria-hidden="true">↑</span>
            Previous
          </LinkTo>

          {{#if this.hasNext}}
            <LinkTo @query={{hash step=this.next}} class={{styles.button}}>
              Next
              <span aria-hidden="true">↓</span>
            </LinkTo>
          {{else}}
            <span
              class="{{styles.button}} {{styles.unavailable}}"
              aria-disabled="true"
            >
              Next
              <span aria-hidden="true">↓</span>
            </span>
          {{/if}}
        {{else}}
          <LinkTo
            @query={{hash step=this.next}}
            class="{{styles.button}} {{styles.begin}}"
          >
            Begin
            <span aria-hidden="true">↓</span>
          </LinkTo>
        {{/if}}
      </div>
    {{/if}}
  </template>
}
