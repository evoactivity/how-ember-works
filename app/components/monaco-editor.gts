import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { modifier } from 'ember-modifier';

import styles from './monaco-editor.module.css';

import type { init } from 'modern-monaco';

type MonacoApi = Awaited<ReturnType<typeof init>>;
type Editor = ReturnType<MonacoApi['editor']['create']>;
type Model = ReturnType<MonacoApi['editor']['createModel']>;

interface MonacoEditorSignature {
  Element: HTMLDivElement;
  Args: {
    content: string;
    language: string;
    readOnly?: boolean;
    onChange?: (value: string) => void;
  };
}

const THEME = 'vitesse-dark';

let monaco: Promise<MonacoApi> | undefined;

/** Monaco is large, so it is downloaded only when the first editor appears. */
function loadMonaco(): Promise<MonacoApi> {
  monaco ??= import('modern-monaco').then((module) => module.init());
  return monaco;
}

export default class MonacoEditor extends Component<MonacoEditorSignature> {
  private editor: Editor | null = null;
  private model: Model | null = null;
  private isApplyingContent = false;

  @tracked private isReady = false;

  setupEditor = modifier((element: HTMLDivElement) => {
    // Monaco needs a real browser. The prerendered page shows the plain code instead.
    if (import.meta.env.SSR) return;

    let isDestroyed = false;

    void loadMonaco().then((api) => {
      if (isDestroyed) return;

      this.model = api.editor.createModel(
        this.args.content,
        this.args.language,
      );
      this.editor = api.editor.create(element, {
        automaticLayout: true,
        fontSize: 14,
        lineHeight: 1.6,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 12, bottom: 12 },
        theme: THEME,
        readOnly: this.args.readOnly ?? false,
        tabSize: 2,
        model: this.model,
      });

      this.model.onDidChangeContent(() => {
        if (!this.isApplyingContent && this.model)
          this.args.onChange?.(this.model.getValue());
      });

      this.isReady = true;
    });

    return () => {
      isDestroyed = true;
      this.editor?.dispose();
      this.model?.dispose();
      this.editor = null;
      this.model = null;
    };
  });

  applyContent = modifier((_element: HTMLDivElement, [content]: [string]) => {
    if (!this.model || this.model.getValue() === content) return;

    this.isApplyingContent = true;
    this.model.setValue(content);
    this.isApplyingContent = false;
  });

  <template>
    <div
      class="monaco-editor-host"
      data-ready={{if this.isReady "true"}}
      ...attributes
    >
      <pre class={{styles.fallback}}><code>{{@content}}</code></pre>
      <div
        class={{styles.surface}}
        {{this.setupEditor}}
        {{this.applyContent @content}}
      ></div>
    </div>
  </template>
}
