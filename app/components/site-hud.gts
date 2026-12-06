import Component from '@glimmer/component';
import { hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { LinkTo } from '@ember/routing';
import { service } from '@ember/service';

import EmberLogo from '#app/assets/logo.svg?current-color';
import { fixture } from '#app/stage/program.ts';
import config from '#config';

import HeapCounter from './heap-counter.gts';
import SceneStepper from './scene-stepper.gts';

import styles from './site-hud.module.css';

import type StageService from '#services/stage.ts';
import type { StageStatus } from '#services/stage.ts';

const { ember } = fixture;
const { rootURL } = config;

const STATUS_TEXT: Record<StageStatus, string> = {
  off: 'Stage standing by',
  loading: 'Stage loading',
  running: 'Stage online',
  unavailable:
    'Stage unavailable. This browser cannot draw it. All the text is still here.',
};

/**
 * The instruments fixed to the edges of the window on every page. The top row
 * has the links, the Ember logo and the heap counter. The bottom row has the
 * state of the stage, the links that step through a scene, and where the
 * recording came from.
 */
export default class SiteHud extends Component {
  @service declare stage: StageService;

  get statusText(): string {
    return STATUS_TEXT[this.stage.status];
  }

  /**
   * On the landing page the list of decks is further down the same page, so
   * the link scrolls to it. From any other page the link is followed as usual.
   */
  showDecks = (event: Event): void => {
    const decks = document.getElementById('decks');
    if (!decks) return;

    event.preventDefault();
    decks.scrollIntoView();
  };

  <template>
    <div class={{styles.hud}}>
      <span
        class="{{styles.corner}} {{styles.topLeft}}"
        aria-hidden="true"
      ></span>
      <span
        class="{{styles.corner}} {{styles.topRight}}"
        aria-hidden="true"
      ></span>
      <span
        class="{{styles.corner}} {{styles.bottomLeft}}"
        aria-hidden="true"
      ></span>
      <span
        class="{{styles.corner}} {{styles.bottomRight}}"
        aria-hidden="true"
      ></span>

      <header class={{styles.top}}>
        <nav class="hud {{styles.nav}}" aria-label="Site">
          <LinkTo @route="index" @query={{hash step=null}}>Home</LinkTo>
          <a href="{{rootURL}}#decks" {{on "click" this.showDecks}}>Index</a>
          <a
            class={{styles.source}}
            href="https://github.com/evoactivity/how-ember-works"
          >Source</a>
        </nav>

        <a class={{styles.ember}} href="https://emberjs.com">
          <EmberLogo class={{styles.logo}}><title>Ember</title></EmberLogo>
        </a>

        <div class={{styles.heap}}>
          <HeapCounter />
        </div>
      </header>

      <footer class="hud {{styles.bottom}}">
        <p class={{styles.status}} data-status={{this.stage.status}}>
          <span class={{styles.lamp}} aria-hidden="true"></span>
          {{this.statusText}}
        </p>

        <div class={{styles.steps}}>
          <SceneStepper />
        </div>

        <p class={{styles.provenance}}>
          Recorded from Ember
          {{ember.version}}
          <span aria-hidden="true">·</span>
          {{ember.commit}}
        </p>
      </footer>
    </div>
  </template>
}
