import { render } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

import CodeBlock from '#components/code-block.gts';

const heading = '<h1>Hello {{@name}}</h1>';

module('Rendering | CodeBlock', function (hooks) {
  setupRenderingTest(hooks);

  test('it shows the code, highlighted', async function (assert) {
    await render(
      <template><CodeBlock @code={{heading}} @language="gts" /></template>,
    );

    assert.dom('figure pre').hasText(heading);
    assert.dom('figure .line').exists({ count: 1 });
    assert.dom('figure pre').exists({ count: 1 });
  });

  test('it shows a file name when one is given', async function (assert) {
    await render(
      <template>
        <CodeBlock @code="{}" @language="json" @name="data.json" />
      </template>,
    );

    assert.dom('figcaption').hasText('data.json');
  });

  test('it shows no file name when none is given', async function (assert) {
    await render(
      <template><CodeBlock @code="{}" @language="json" /></template>,
    );

    assert.dom('figcaption').doesNotExist();
  });
});
