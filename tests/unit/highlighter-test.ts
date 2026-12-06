import { module, test } from 'qunit';

import {
  escapeHtml,
  highlight,
  highlightIfLoaded,
} from '#utils/highlighter.ts';

module('Unit | highlighter', function () {
  test('escapeHtml escapes the characters that would be read as markup', function (assert) {
    assert.strictEqual(
      escapeHtml('<a href="x">&</a>'),
      '&lt;a href="x"&gt;&amp;&lt;/a&gt;',
    );
  });

  test('highlight wraps each line and colours tokens with CSS variables', async function (assert) {
    const html = await highlight('const one = 1;\nconst two = 2;', 'ts');
    const container = document.createElement('div');
    container.innerHTML = html;

    assert.strictEqual(container.querySelectorAll('.line').length, 2);
    assert.strictEqual(container.textContent, 'const one = 1;\nconst two = 2;');
    assert.true(html.includes('var(--shiki-token-keyword)'));
  });

  test('highlightIfLoaded answers without waiting once the language has been loaded', async function (assert) {
    await highlight('{}', 'json');

    assert.true(
      highlightIfLoaded('{"a": 1}', 'json')?.includes('class="line"'),
    );
  });
});
