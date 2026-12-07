import Component from '@glimmer/component';
import { LinkTo } from '@ember/routing';

import {
  findChapter,
  formatChapterNumber,
  getNextChapter,
  getPartLabel,
  getPreviousChapter,
  type Chapter,
} from '#app/chapters.ts';
import pageTitle from '#app/helpers/page-title.ts';

import styles from './chapter-placeholder.module.css';

interface ChapterPlaceholderSignature {
  Args: { slug: string };
}

/** The page of a chapter whose scene has not been built yet. */
export default class ChapterPlaceholder extends Component<ChapterPlaceholderSignature> {
  get chapter(): Chapter {
    return findChapter(this.args.slug);
  }

  get number(): string {
    return formatChapterNumber(this.chapter);
  }

  get partLabel(): string {
    return getPartLabel(this.chapter.part);
  }

  get previous(): Chapter | undefined {
    return getPreviousChapter(this.chapter);
  }

  get next(): Chapter | undefined {
    return getNextChapter(this.chapter);
  }

  <template>
    {{pageTitle this.chapter.title}}

    <article class={{styles.chapter}}>
      <p class="hud {{styles.eyebrow}}">
        <span>{{this.partLabel}}
          ·
          <span class={{styles.number}}>{{this.number}}</span></span>
        <span class={{styles.rule}} aria-hidden="true"></span>
        <span>{{this.chapter.part.title}}</span>
      </p>

      <h1 class="display {{styles.heading}}">{{this.chapter.title}}</h1>
      <p class={{styles.summary}}>{{this.chapter.summary}}</p>

      <aside class={{styles.notice}}>
        <p class="hud {{styles.noticeLabel}}">In construction</p>
        <p>This chapter is not built yet. It will be built around one thing you
          can operate.
          {{this.chapter.interactive}}</p>
      </aside>

      <nav class={{styles.pager}} aria-label="Previous and next chapter">
        {{#if this.previous}}
          <LinkTo @route={{this.previous.slug}} class={{styles.link}}>
            <span class="hud">←
              <span class={{styles.number}}>{{formatChapterNumber
                  this.previous
                }}</span></span>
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
            <span class="hud"><span
                class={{styles.number}}
              >{{formatChapterNumber this.next}}</span>
              →</span>
            <span class={{styles.linkTitle}}>{{this.next.title}}</span>
          </LinkTo>
        {{/if}}
      </nav>
    </article>
  </template>
}
