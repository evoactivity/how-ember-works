import Route from '@ember/routing/route';

import { loadHighlighter } from '#utils/highlighter.ts';

export default class ApplicationRoute extends Route {
  async beforeModel(): Promise<void> {
    // Code must be highlighted during the first render pass of the prerender.
    // Content from a later pass has no rehydration markers, and the browser
    // would then render it a second time.
    if (import.meta.env.SSR) await loadHighlighter();
  }
}
