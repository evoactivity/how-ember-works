import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { LinkTo } from '@ember/routing';
import { service } from '@ember/service';
import { trustHTML } from '@ember/template';

import { modifier } from 'ember-modifier';

import CodeBlock from '#components/code-block.gts';
import ChapterIndex from '#components/chapter-index.gts';
import pageTitle from '#app/helpers/page-title.ts';
import scramble from '#app/modifiers/scramble.ts';
import scrollProgress from '#app/modifiers/scroll-progress.ts';
import {
  BEAT_FADE,
  BEATS,
  countCompiledWords,
  getCameraHeight,
  getReadableBeat,
  isTitleReadable,
  TITLE_EXIT,
} from '#app/stage/directors/descent.ts';
import {
  CELL_HEIGHT,
  formatAddress,
  getRowAtHeight,
  HEAP_COLUMNS,
  HEAP_SIZE,
} from '#app/stage/heap.ts';
import { fixture, heap } from '#app/stage/program.ts';

import styles from './index.module.css';

import type SceneStepsService from '#services/scene-steps.ts';
import type StageService from '#services/stage.ts';

const source = fixture.sources[0]?.code.trim() ?? '';
const sourceName = fixture.sources[0]?.name ?? '';
const sharedWords = heap.sharedEnd;
const sharedRoutines = heap.regions.filter(
  (region) => region.kind === 'shared',
).length;
const templateWords = heap.template.end - heap.template.start;
const heapSize = HEAP_SIZE.toLocaleString('en');

/** The CSS reads when a caption is on screen from these custom properties. */
function beatTiming(index: number) {
  const beat = BEATS[index];
  if (!beat) throw new Error(`There is no caption number ${index}.`);

  return trustHTML(
    `--from: ${beat.from}; --to: ${beat.to}; --fade: ${BEAT_FADE}`,
  );
}

const titleTiming = trustHTML(`--exit-at: ${TITLE_EXIT}`);

/**
 * The landing page. Scrolling moves a camera down the heap wall to the place
 * where a template is compiled. The text is timed against the same scroll.
 */
export default class Landing extends Component {
  @service declare stage: StageService;
  @service('scene-steps') declare sceneSteps: SceneStepsService;

  /** How far the page has scrolled through the descent, from 0 to 1. */
  @tracked progress = 0;

  onProgress = (progress: number, element: HTMLElement): void => {
    // With reduced motion the page is an ordinary document, and the stage holds its last frame.
    this.stage.direct('descent', this.stage.input.reducedMotion ? 1 : progress);
    this.progress = progress;
    this.sceneSteps.follow(progress);

    // The ruler at the edge of the window moves with the camera, one mark for each row.
    element.style.setProperty(
      '--depth',
      (this.cameraHeight / CELL_HEIGHT).toFixed(2),
    );
  };

  /** Runs when the scene's track is in the document, and again never. */
  arrive = modifier((track: HTMLElement) => {
    this.sceneSteps.arrive(track);
  });

  get cameraHeight(): number {
    return getCameraHeight(this.progress, heap);
  }

  get row(): string {
    return String(getRowAtHeight(this.cameraHeight)).padStart(4, '0');
  }

  get address(): string {
    return formatAddress(getRowAtHeight(this.cameraHeight) * HEAP_COLUMNS);
  }

  get cellsWritten(): number {
    return sharedWords + countCompiledWords(this.progress, heap);
  }

  /**
   * The captions are stacked in the same place, and all but one are invisible.
   * Only the one that can be read takes the pointer, so that its text can be
   * selected and its links used.
   */
  get readableBeat(): number {
    return getReadableBeat(this.progress);
  }

  get isTitleReadable(): boolean {
    return isTitleReadable(this.progress);
  }

  <template>
    {{pageTitle}}

    <div
      class={{styles.track}}
      data-scene="descent"
      {{this.arrive}}
      {{scrollProgress this.onProgress}}
    >
      <div class={{styles.viewport}}>
        <header
          class={{styles.title}}
          style={{titleTiming}}
          data-readable={{if this.isTitleReadable "true"}}
        >
          <p class="hud {{styles.eyebrow}}">
            <span>Glimmer VM</span>
            <span class={{styles.eyebrowRule}} aria-hidden="true"></span>
            <span>A guided descent</span>
          </p>

          <h1 class="display {{styles.heading}}">
            <span class={{styles.line}} data-text="How" {{scramble}}><span
              >How</span></span>
            <span class={{styles.line}} data-text="Ember" {{scramble}}><span
                class={{styles.hot}}
              >Ember</span></span>
            <span class={{styles.line}} data-text="Works" {{scramble}}><span
              >Works</span></span>
          </h1>

          <p class={{styles.lede}}>
            Ember turns every template into a program for a small virtual
            machine. Scroll down to go inside it.
          </p>
        </header>

        <p class="hud {{styles.cue}}" aria-hidden="true">
          <span class={{styles.cueTrack}}></span>
          Scroll to descend
        </p>

        <ol class={{styles.beats}}>
          <li
            class={{styles.beat}}
            style={{beatTiming 0}}
            data-readable={{if (eq this.readableBeat 0) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">01</p>
            <p class={{styles.beatText}}>Every Ember app carries a small
              <em>virtual machine</em>.</p>
            <p class={{styles.beatNote}}>
              It is called Glimmer. Its job is to turn templates into a page,
              and then to keep that page up to date.
            </p>
          </li>

          <li
            class={{styles.beat}}
            style={{beatTiming 1}}
            data-readable={{if (eq this.readableBeat 1) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">02</p>
            <p class={{styles.beatText}}>Your templates are not compiled into
              JavaScript.</p>
            <p class={{styles.beatNote}}>
              They are compiled into numbers. The machine reads the numbers, one
              at a time, and does what they say.
            </p>
          </li>

          <li
            class={{styles.beat}}
            style={{beatTiming 2}}
            data-readable={{if (eq this.readableBeat 2) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">03</p>
            <p class={{styles.beatText}}>This wall is the machine’s
              <em>memory</em>.</p>
            <p class={{styles.beatNote}}>
              It is called the heap. It starts with
              <strong>{{heapSize}}</strong>
              cells. Each one holds a single 32-bit number, and nearly all of
              them are empty.
            </p>
          </li>

          <li
            class="{{styles.beat}} {{styles.high}}"
            style={{beatTiming 3}}
            data-readable={{if (eq this.readableBeat 3) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">04</p>
            <p class={{styles.beatText}}>The first
              <em>{{sharedWords}}</em>
              cells are already written.</p>
            <p class={{styles.beatNote}}>
              They hold
              {{sharedRoutines}}
              short routines that every template uses. The machine writes them
              once, before it renders anything.
            </p>
          </li>

          <li
            class="{{styles.beat}} {{styles.high}} {{styles.lower}}"
            style={{beatTiming 4}}
            data-readable={{if (eq this.readableBeat 4) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">05</p>
            <p class={{styles.beatText}}>A template renders for the first time.</p>
            <CodeBlock
              class={{styles.source}}
              @code={{source}}
              @language="gts"
              @name={{sourceName}}
            />
            <p class={{styles.beatNote}}>
              The machine compiles it on the spot, into
              <strong>{{templateWords}}</strong>
              numbers. That is the whole program for this heading.
            </p>
          </li>

          <li
            class="{{styles.beat}} {{styles.high}}"
            style={{beatTiming 5}}
            data-readable={{if (eq this.readableBeat 5) "true"}}
          >
            <p class="hud {{styles.beatIndex}}">06</p>
            <p class={{styles.beatText}}>Now the machine
              <em>runs</em>
              them.</p>
            <p class={{styles.actions}}>
              <LinkTo @route="the-machine" class="hud {{styles.enter}}">
                Enter the machine
                <span aria-hidden="true">→</span>
              </LinkTo>
              <LinkTo
                @route="why-a-virtual-machine"
                class="hud {{styles.alternative}}"
              >
                Or start at the beginning
              </LinkTo>
            </p>
          </li>
        </ol>

        <div class="hud {{styles.gauge}}" aria-hidden="true">
          <div class={{styles.gaugeRule}}></div>
          <p class={{styles.gaugeReadout}}>
            <span>Row</span>
            <strong>{{this.row}}</strong>
            <span>Addr</span>
            <strong>{{this.address}}</strong>
          </p>
        </div>

        <p class="hud {{styles.counter}}" aria-hidden="true">
          <span>Cells written</span>
          <strong>{{this.cellsWritten}}</strong>
          <span>of {{heapSize}}</span>
        </p>
      </div>

    </div>

    <ChapterIndex />
  </template>
}
