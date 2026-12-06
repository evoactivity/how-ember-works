const SITE_NAME = 'How Ember Works';

/**
 * Sets the document title. During the prerender this writes the `<title>` element
 * of the page being built.
 */
export default function pageTitle(title?: string): void {
  document.title = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
}
