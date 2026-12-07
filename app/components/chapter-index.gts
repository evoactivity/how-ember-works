import { LinkTo } from '@ember/routing';

import {
  CHAPTERS,
  formatChapterNumber,
  getChaptersInPart,
  getPartLabel,
  PARTS,
  SECTORS,
} from '#app/chapters.ts';

import styles from './chapter-index.module.css';

const chapterCount = CHAPTERS.length;
const sectorCount = SECTORS.length;

/** The contents of the site: every chapter, grouped into sectors, in reading order. */
<template>
  <section id="index" class={{styles.index}}>
    <header class={{styles.header}}>
      <h2 class="display {{styles.heading}}">Index</h2>
      <p class="hud {{styles.count}}">
        {{chapterCount}}
        chapters
        <span aria-hidden="true">·</span>
        {{sectorCount}}
        sectors
      </p>
    </header>

    {{#each PARTS as |part|}}
      <section class={{styles.part}}>
        <header class={{styles.partHeader}}>
          <p class="hud {{styles.partLabel}}">{{getPartLabel part}}</p>
          <h3 class={{styles.partTitle}}>{{part.title}}</h3>
          <p class={{styles.partSummary}}>{{part.summary}}</p>
        </header>

        <ol class={{styles.chapters}}>
          {{#each (getChaptersInPart part) as |chapter|}}
            <li>
              <LinkTo @route={{chapter.slug}} class={{styles.chapter}}>
                <span class="hud {{styles.number}}">{{formatChapterNumber
                    chapter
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
