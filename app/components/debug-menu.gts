import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { registerDestructor } from '@ember/destroyable';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { service } from '@ember/service';

import styles from './debug-menu.module.css';

import type Owner from '@ember/owner';
import type StageService from '#services/stage.ts';

const STORAGE_KEY = 'debug-menu';

function readIsOpen(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'open';
  } catch {
    // Storage is unavailable. The menu starts closed.
    return false;
  }
}

function storeIsOpen(isOpen: boolean): void {
  try {
    if (isOpen) sessionStorage.setItem(STORAGE_KEY, 'open');
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is unavailable. The menu is closed again after a reload.
  }
}

/** True when a key press is meant for a field the visitor is typing in. */
function isTyping(event: KeyboardEvent): boolean {
  return (
    event.target instanceof HTMLElement &&
    (event.target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))
  );
}

/**
 * A menu for looking closely at the scene's motion. It stops the scene's clock
 * and moves it one frame at a time, forwards or backwards. The camera still
 * follows the scroll position and the pointer while the clock is stopped.
 *
 * Shift and D opens and closes it. While it is open, P pauses and plays, and
 * the comma and full stop keys move one frame back and forward. It stays open
 * across reloads until it is closed.
 */
export default class DebugMenu extends Component {
  @service declare stage: StageService;

  @tracked isOpen = import.meta.env.SSR ? false : readIsOpen();
  @tracked isPaused = false;
  @tracked frame = 0;

  constructor(owner: Owner, args: object) {
    super(owner, args);

    if (import.meta.env.SSR) return;

    // The service is looked up now. It cannot be looked up while the app is being destroyed.
    const { clock } = this.stage;

    document.addEventListener('keydown', this.onKey);
    registerDestructor(this, () => {
      document.removeEventListener('keydown', this.onKey);
      // The scene must not be left stopped with no menu to start it again.
      clock.isPaused = false;
    });
  }

  get seconds(): string {
    return (this.frame / 60).toFixed(3);
  }

  onKey = (event: KeyboardEvent): void => {
    if (isTyping(event) || event.metaKey || event.ctrlKey || event.altKey)
      return;

    if (event.shiftKey && event.code === 'KeyD') this.toggleOpen();
    else if (!this.isOpen) return;
    else if (event.code === 'KeyP') this.togglePause();
    else if (event.key === ',') this.step(-1);
    else if (event.key === '.') this.step(1);
  };

  toggleOpen = (): void => {
    this.isOpen = !this.isOpen;
    storeIsOpen(this.isOpen);

    // Closing the menu starts the scene again.
    if (!this.isOpen) this.setPaused(false);
  };

  togglePause = (): void => {
    this.setPaused(!this.isPaused);
  };

  /** Moves the scene by whole frames. It stops the scene first if it is running. */
  step = (frames: number): void => {
    this.setPaused(true);
    this.stage.clock.step(frames);
    this.frame = this.stage.clock.frame;
  };

  private setPaused(isPaused: boolean): void {
    this.stage.clock.isPaused = isPaused;
    this.isPaused = isPaused;
    this.frame = this.stage.clock.frame;
  }

  <template>
    {{#if this.isOpen}}
      {{! A press in here does not stop a scroll that is under way. See utils/scroll.ts. }}
      <div class="hud {{styles.menu}}" data-debug-menu data-scroll-control>
        <p class={{styles.heading}}>
          Debug
          <button
            type="button"
            class={{styles.close}}
            aria-label="Close the debug menu"
            {{on "click" this.toggleOpen}}
          >×</button>
        </p>

        <p class={{styles.readout}} data-debug-readout>
          {{#if this.isPaused}}
            Frame
            <strong>{{this.frame}}</strong>
            <span>{{this.seconds}} s</span>
          {{else}}
            Running
          {{/if}}
        </p>

        <div class={{styles.buttons}}>
          <button type="button" {{on "click" (fn this.step -10)}}>−10</button>
          <button type="button" {{on "click" (fn this.step -1)}}>−1</button>
          <button
            type="button"
            class={{styles.play}}
            {{on "click" this.togglePause}}
          >{{if this.isPaused "Play" "Pause"}}</button>
          <button type="button" {{on "click" (fn this.step 1)}}>+1</button>
          <button type="button" {{on "click" (fn this.step 10)}}>+10</button>
        </div>

        <p class={{styles.keys}}>
          P pause
          <span aria-hidden="true">·</span>
          , and . one frame
          <span aria-hidden="true">·</span>
          Shift D close
        </p>
      </div>
    {{/if}}
  </template>
}
