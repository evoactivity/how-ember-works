import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { trustHTML } from '@ember/template';
import { waitForPromise } from '@ember/test-waiters';
import { modifier } from 'ember-modifier';

import {
  escapeHtml,
  highlight,
  highlightIfLoaded,
  type Language,
} from '#utils/highlighter.ts';

import styles from './code-block.module.css';

interface CodeBlockSignature {
  Element: HTMLElement;
  Args: {
    code: string;
    language: Language;
    /** A file name shown above the code. */
    name?: string;
  };
}

export default class CodeBlock extends Component<CodeBlockSignature> {
  @tracked private highlighted: {
    code: string;
    language: Language;
    html: string;
  } | null = null;

  /**
   * The highlighted code when it is available, and the plain code until then.
   *
   * The prerender loads Shiki before it renders, so its pages contain highlighted code.
   * During rehydration Glimmer keeps that HTML and does not compare it with this value,
   * so the browser shows highlighted code while holding only the plain version here.
   */
  get html() {
    const { code, language } = this.args;
    const { highlighted } = this;

    const html =
      highlighted?.code === code && highlighted.language === language
        ? highlighted.html
        : highlightIfLoaded(code, language);

    return trustHTML(
      html ?? `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`,
    );
  }

  highlightCode = modifier(
    (element: HTMLElement, [code, language]: [string, Language]) => {
      // Shiki wraps every line in a `.line` element. If those are present,
      // the code is already highlighted and Shiki is not downloaded.
      if (element.querySelector('.line')) return;

      let cancelled = false;

      void waitForPromise(
        highlight(code, language).then((html) => {
          if (!cancelled) this.highlighted = { code, language, html };
        }),
      );

      return () => {
        cancelled = true;
      };
    },
  );

  <template>
    <figure class={{styles.block}} ...attributes>
      {{#if @name}}
        <figcaption class="hud {{styles.name}}">{{@name}}</figcaption>
      {{/if}}
      <div
        class={{styles.code}}
        {{this.highlightCode @code @language}}
      >{{this.html}}</div>
    </figure>
  </template>
}
