import type { ScenarioDescription } from '../recorder.ts';

export default {
  title: 'A heading with one dynamic value',
  args: { name: 'Ember' },
  updates: [{ name: 'Glimmer' }],
} satisfies ScenarioDescription;
