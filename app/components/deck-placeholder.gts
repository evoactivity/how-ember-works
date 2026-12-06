import Component from '@glimmer/component';
import { LinkTo } from '@ember/routing';

import {
  CHAPTERS,
  findChapter,
  getChapterNumber,
  getNextChapter,
  getPreviousChapter,
  type Chapter,
} from '#app/chapters.ts';
import pageTitle from '#app/helpers/page-title.ts';

import styles from './deck-placeholder.module.css';

interface DeckPlaceholderSignature {
  Args: { slug: string };
}

const deckCount = CHAPTERS.length;

function formatNumber(number: number): string {
  return String(number).padStart(2, '0');
}

/** The page of a deck whose scene has not been built yet. */
export default class DeckPlaceholder extends Component<DeckPlaceholderSignature> {
  get chapter(): Chapter {
    return findChapter(this.args.slug);
  }

  get number(): string {
    return formatNumber(getChapterNumber(this.chapter));
  }

  get previous(): Chapter | undefined {
    return getPreviousChapter(this.chapter);
  }

  get next(): Chapter | undefined {
    return getNextChapter(this.chapter);
  }

  <template>
    {{pageTitle this.chapter.title}}

    <article class={{styles.deck}}>
      <p class="hud {{styles.eyebrow}}">
        <span>Deck {{this.number}} / {{deckCount}}</span>
        <span class={{styles.rule}} aria-hidden="true"></span>
        <span>{{this.chapter.part.title}}</span>
      </p>

      <h1 class="display {{styles.heading}}">{{this.chapter.title}}</h1>
      <p class={{styles.summary}}>{{this.chapter.summary}}</p>

      <aside class={{styles.notice}}>
        <p class="hud {{styles.noticeLabel}}">In construction</p>
        <p>This deck is not built yet. It will be built around one thing you can
          operate.
          {{this.chapter.interactive}}</p>
      </aside>

      <nav class={{styles.pager}} aria-label="Previous and next deck">
        {{#if this.previous}}
          <LinkTo @route={{this.previous.slug}} class={{styles.link}}>
            <span class="hud">← Deck
              {{formatNumber (getChapterNumber this.previous)}}</span>
            <span class={{styles.linkTitle}}>{{this.previous.title}}</span>
          </LinkTo>
        {{else}}
          <LinkTo @route="index" class={{styles.link}}>
            <span class="hud">← Back to</span>
            <span class={{styles.linkTitle}}>The surface</span>
          </LinkTo>
        {{/if}}

        {{#if this.next}}
          <LinkTo
            @route={{this.next.slug}}
            class="{{styles.link}} {{styles.forward}}"
          >
            <span class="hud">Deck
              {{formatNumber (getChapterNumber this.next)}}
              →</span>
            <span class={{styles.linkTitle}}>{{this.next.title}}</span>
          </LinkTo>
        {{/if}}
      </nav>
    </article>
  </template>
}
