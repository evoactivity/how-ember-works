import { LinkTo } from '@ember/routing';

import {
  CHAPTERS,
  getChapterNumber,
  getChaptersInPart,
  PARTS,
} from '#app/chapters.ts';

import styles from './deck-manifest.module.css';

const deckCount = CHAPTERS.length;
const partCount = PARTS.length;

function formatNumber(number: number): string {
  return String(number).padStart(2, '0');
}

function getPartLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** The contents of the site: every deck of the machine, in the order they are visited. */
<template>
  <section id="decks" class={{styles.manifest}}>
    <header class={{styles.header}}>
      <h2 class="display {{styles.heading}}">Index</h2>
      <p class="hud {{styles.count}}">
        {{deckCount}}
        decks
        <span aria-hidden="true">·</span>
        {{partCount}}
        sectors
      </p>
    </header>

    {{#each PARTS as |part index|}}
      <section class={{styles.part}}>
        <header class={{styles.partHeader}}>
          <p class="hud {{styles.partLabel}}">Sector {{getPartLetter index}}</p>
          <h3 class={{styles.partTitle}}>{{part.title}}</h3>
          <p class={{styles.partSummary}}>{{part.summary}}</p>
        </header>

        <ol class={{styles.decks}}>
          {{#each (getChaptersInPart part) as |chapter|}}
            <li>
              <LinkTo @route={{chapter.slug}} class={{styles.deck}}>
                <span class="hud {{styles.number}}">{{formatNumber
                    (getChapterNumber chapter)
                  }}</span>
                <span class={{styles.title}}>{{chapter.title}}</span>
                <span class={{styles.summary}}>{{chapter.summary}}</span>
                <span
                  class="hud {{styles.state}}"
                  data-built={{if chapter.isBuilt "true"}}
                >
                  {{if chapter.isBuilt "Online" "In construction"}}
                </span>
              </LinkTo>
            </li>
          {{/each}}
        </ol>
      </section>
    {{/each}}
  </section>
</template>
