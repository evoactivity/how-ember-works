import type {
  DomNode,
  Fixture,
  Instruction,
  UpdatingNode,
} from '#app/traces/fixture.ts';

export interface MarkupToken {
  text: string;
  /** Dynamic text is written by an updating opcode. Everything else never changes. */
  kind: 'static' | 'dynamic';
}

export interface UpdatingStep {
  name: string;
  depth: number;
}

/** The compiled template of the component that was rendered, without the shared routines. */
export function getRootTemplateInstructions(fixture: Fixture): Instruction[] {
  const region = fixture.regions.find(
    (candidate) => candidate.label === 'root template',
  );
  if (!region)
    throw new Error(`The fixture "${fixture.id}" has no root template region.`);

  return fixture.instructions.filter(
    (instruction) =>
      instruction.address >= region.start && instruction.address < region.end,
  );
}

export function countWords(instructions: Instruction[]): number {
  return instructions.reduce(
    (total, instruction) => total + instruction.size,
    0,
  );
}

/**
 * The number of instructions the first render executed for the template itself.
 * The shared `main` routine, which sets up any root component, is left out.
 */
export function countTemplateInstructionsExecuted(fixture: Fixture): number {
  const main = fixture.regions.find(
    (region) => region.label === 'stdlib: main',
  );
  const render = fixture.phases[0];
  if (!main || !render)
    throw new Error(`The fixture "${fixture.id}" has no initial render.`);

  return render.events.filter(
    (event) =>
      event.kind === 'append' &&
      (event.address < main.start || event.address >= main.end),
  ).length;
}

/** The updating program after the first render, flattened with each opcode's depth. */
export function getUpdatingSteps(fixture: Fixture): UpdatingStep[] {
  const steps: UpdatingStep[] = [];

  function visit(nodes: UpdatingNode[], depth: number): void {
    for (const node of nodes) {
      steps.push({ name: node.name.replace(/Opcode$/, ''), depth });
      visit(node.children ?? [], depth + 1);
    }
  }

  visit(fixture.phases[0]?.updating ?? [], 0);

  return steps;
}

/** The ids of the DOM nodes that an updating opcode holds on to, so that it can change them. */
export function getDynamicNodeIds(fixture: Fixture): Set<number> {
  const ids = new Set<number>();

  function visit(nodes: UpdatingNode[]): void {
    for (const node of nodes) {
      for (const field of Object.values(node.fields)) {
        const match = field.type === 'node' ? /#(\d+)$/.exec(field.text) : null;
        if (match?.[1]) ids.add(Number(match[1]));
      }
      visit(node.children ?? []);
    }
  }

  visit(fixture.phases[0]?.updating ?? []);

  return ids;
}

/** The rendered page as markup, split so that the dynamic parts can be coloured. */
export function getMarkupTokens(fixture: Fixture): MarkupToken[] {
  const dynamicIds = getDynamicNodeIds(fixture);
  const tokens: MarkupToken[] = [];

  function push(text: string, kind: MarkupToken['kind']): void {
    const last = tokens.at(-1);
    if (last?.kind === kind) last.text += text;
    else tokens.push({ text, kind });
  }

  function visit(node: DomNode): void {
    const kind = dynamicIds.has(node.id) ? 'dynamic' : 'static';

    if (node.type === 'text') {
      push(node.value ?? '', kind);
    } else if (node.type === 'comment') {
      push(`<!--${node.value ?? ''}-->`, kind);
    } else {
      const attributes = (node.attributes ?? [])
        .map(([name, value]) => ` ${name}="${value}"`)
        .join('');

      push(`<${node.name}${attributes}>`, kind);
      for (const child of node.children ?? []) visit(child);
      push(`</${node.name}>`, kind);
    }
  }

  // The root is the element the component was rendered into, which is not part of its output.
  for (const child of fixture.phases[0]?.dom.children ?? []) visit(child);

  return tokens;
}

/** Formats an instruction's header word the way the bytecode chapter writes it. */
export function formatHeaderWord(word: number): string {
  return `0x${word.toString(16).padStart(4, '0')}`;
}
