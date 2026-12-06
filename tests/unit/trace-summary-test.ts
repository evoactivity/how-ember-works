import { module, test } from 'qunit';

import hello from '#app/traces/hello.json';
import toggle from '#app/traces/toggle.json';
import {
  countTemplateInstructionsExecuted,
  countWords,
  formatHeaderWord,
  getDynamicNodeIds,
  getMarkupTokens,
  getRootTemplateInstructions,
  getUpdatingSteps,
} from '#utils/trace-summary.ts';

import type { Fixture } from '#app/traces/fixture.ts';

const helloFixture = hello as unknown as Fixture;
const toggleFixture = toggle as unknown as Fixture;

module('Unit | trace summary', function () {
  test('the root template instructions start with the element and end with Return', function (assert) {
    const names = getRootTemplateInstructions(helloFixture).map(
      (instruction) => instruction.name,
    );

    assert.strictEqual(names[0], 'OpenElement');
    assert.strictEqual(names.at(-1), 'Return');
  });

  test('the word count is one header word plus one word per operand', function (assert) {
    const instructions = getRootTemplateInstructions(helloFixture);
    const operands = instructions.reduce(
      (total, instruction) => total + Object.keys(instruction.operands).length,
      0,
    );

    assert.strictEqual(
      countWords(instructions),
      instructions.length + operands,
    );
  });

  test('instructions executed for the template leave out the root setup routine', function (assert) {
    const all = helloFixture.phases[0]?.events.length ?? 0;
    const forTemplate = countTemplateInstructionsExecuted(helloFixture);

    assert.true(forTemplate > 0);
    assert.true(forTemplate < all);
  });

  test('the updating steps keep their nesting', function (assert) {
    assert.deepEqual(getUpdatingSteps(helloFixture), [
      { name: 'JumpIfNotModified', depth: 0 },
      { name: 'BeginTrackFrame', depth: 0 },
      { name: 'Try', depth: 0 },
      { name: 'AssertFilter', depth: 1 },
      { name: 'DynamicTextContent', depth: 1 },
      { name: 'EndTrackFrame', depth: 0 },
    ]);
  });

  test('only the text written from the argument is dynamic', function (assert) {
    assert.deepEqual(getMarkupTokens(helloFixture), [
      { text: '<h1>Hello ', kind: 'static' },
      { text: 'Ember', kind: 'dynamic' },
      { text: '</h1>', kind: 'static' },
    ]);
  });

  test('a fixture with a conditional block has one dynamic text node', function (assert) {
    assert.strictEqual(getDynamicNodeIds(toggleFixture).size, 1);
  });

  test('a header word is written as four hexadecimal digits', function (assert) {
    assert.strictEqual(formatHeaderWord(0x130), '0x0130');
    assert.strictEqual(formatHeaderWord(0x405), '0x0405');
  });
});
