import Component from '@glimmer/component';
import { service } from '@ember/service';

import flashOnChange from '#app/modifiers/flash-on-change.ts';
import { HEAP_SIZE } from '#app/stage/heap.ts';

import styles from './heap-counter.module.css';

import type StageService from '#services/stage.ts';

const heapSize = HEAP_SIZE.toLocaleString('en');

/**
 * The count of heap cells that are written, shown in the top left of the
 * instruments on every page. It follows the scene: on the landing page it rises
 * as the template is written, and the number flashes each time.
 */
export default class HeapCounter extends Component {
  @service declare stage: StageService;

  <template>
    <p class="hud {{styles.counter}}" data-heap-counter>
      <span>Heap</span>
      <strong
        {{flashOnChange this.stage.cellsWritten this.stage.scene}}
      >{{this.stage.cellsWritten}}</strong>
      <span class={{styles.total}}>/ {{heapSize}} cells</span>
    </p>
  </template>
}
