import type { ScenarioDescription } from '../recorder.ts';

export default {
  title: 'A child component beside a conditional block',
  args: { name: 'Ember', show: true },
  updates: [{ show: false }, { show: true }, { name: 'Glimmer' }],
} satisfies ScenarioDescription;
