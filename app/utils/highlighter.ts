import type { HighlighterCore } from 'shiki/core';

export type Language = 'gts' | 'ts' | 'json' | 'handlebars';

const LANGUAGES: Record<Language, () => Promise<unknown>> = {
  gts: () => import('shiki/langs/gts.mjs'),
  ts: () => import('shiki/langs/ts.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  handlebars: () => import('shiki/langs/handlebars.mjs'),
};

const THEME = 'site';

let loading: Promise<HighlighterCore> | undefined;
let highlighter: HighlighterCore | undefined;

/**
 * Shiki is imported on first use, so a page that was prerendered with its code
 * already highlighted does not download it.
 */
async function getHighlighter(): Promise<HighlighterCore> {
  loading ??= (async () => {
    const [
      { createCssVariablesTheme, createHighlighterCore },
      { createJavaScriptRegexEngine },
    ] = await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
    ]);

    highlighter = await createHighlighterCore({
      // The colours are CSS variables, defined with the rest of the palette in tokens.css.
      themes: [
        createCssVariablesTheme({ name: THEME, variablePrefix: '--shiki-' }),
      ],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    });

    return highlighter;
  })();

  return loading;
}

async function loadLanguage(language: Language): Promise<HighlighterCore> {
  const instance = await getHighlighter();

  if (!instance.getLoadedLanguages().includes(language)) {
    await instance.loadLanguage(LANGUAGES[language]() as never);
  }

  return instance;
}

/**
 * Loads Shiki and every language. The prerender calls this before it renders a page,
 * so that `highlightIfLoaded` has a result during the first render pass.
 */
export async function loadHighlighter(): Promise<void> {
  await Promise.all((Object.keys(LANGUAGES) as Language[]).map(loadLanguage));
}

export async function highlight(
  code: string,
  language: Language,
): Promise<string> {
  const instance = await loadLanguage(language);

  return instance.codeToHtml(code, { lang: language, theme: THEME });
}

/** Highlights without waiting. Returns null when Shiki or the language is not loaded yet. */
export function highlightIfLoaded(
  code: string,
  language: Language,
): string | null {
  if (!highlighter?.getLoadedLanguages().includes(language)) return null;

  return highlighter.codeToHtml(code, { lang: language, theme: THEME });
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
