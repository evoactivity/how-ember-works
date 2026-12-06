/**
 * Records what the Glimmer VM does while Ember renders and then updates a component.
 *
 * This module is loaded through the Ember repo's Vite config (see run.mjs), so the
 * imports below resolve to Ember's source with the VM's local debug mode enabled.
 * Nothing in the Ember checkout is modified. The recorder wraps hooks that the VM
 * already calls in debug mode.
 */
import { debugOp } from '@glimmer/debug/lib/debug';
import { REFERENCE } from '@glimmer/reference/lib/reference';
import { APPEND_OPCODES } from '@glimmer/runtime/lib/opcodes';
import { UpdatingVM } from '@glimmer/runtime/lib/vm/update';
import { CONSTANT_TAG, CURRENT_TAG, valueForTag } from '@glimmer/validator';
import { ENV } from '@ember/-internals/environment';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import { tracked } from '@glimmer/tracking';
import createHTMLDocument from '@simple-dom/document';

import type {
  DomNode,
  Fixture,
  Instruction,
  Phase,
  ProgramRegion,
  Registers,
  TraceEvent,
  UpdatingNode,
  Value,
  VmState,
} from '../../app/traces/fixture.ts';

/** The contents of a `<id>.scenario.ts` file. It describes one run of the component in `<id>.gts`. */
export interface ScenarioDescription {
  title: string;
  /** The arguments for the initial render. */
  args: Record<string, unknown>;
  /** Each entry changes some arguments and causes one update pass. */
  updates?: Record<string, unknown>[];
}

export interface ScenarioInfo {
  id: string;
  sources: Fixture['sources'];
  ember: Fixture['ember'];
}

interface NodeLike {
  nodeType: number;
  nodeName: string;
  nodeValue: string | null;
  firstChild: NodeLike | null;
  nextSibling: NodeLike | null;
  attributes?: ArrayLike<{ name: string; value: string }>;
}

interface OpcodeLike {
  evaluate(vm: unknown): void;
  children?: OpcodeLike[];
}

const REGISTER_NAMES = [
  'pc',
  'ra',
  'fp',
  'sp',
  's0',
  's1',
  't0',
  't1',
  'v0',
] as const;

/** Ids stay the same for one object across every snapshot, so the site can animate changes. */
class Ids {
  private ids = new WeakMap<object, number>();
  private next = 1;

  get(object: object): number {
    let id = this.ids.get(object);
    if (id === undefined) {
      id = this.next++;
      this.ids.set(object, id);
    }
    return id;
  }
}

let recording: Recording | null = null;
let installed = false;

class Recording {
  readonly nodeIds = new Ids();
  readonly opcodeIds = new Ids();
  readonly events: TraceEvent[] = [];
  /** The first block label seen at each heap address, used to label program regions. */
  readonly blockAt = new Map<number, string>();
  readonly metaAt = new Map<number, unknown>();
  readonly executed = new Set<number>();

  context: any = null;
  rootUpdating: OpcodeLike[] | null = null;
  pendingAppend: Extract<TraceEvent, { kind: 'append' }> | null = null;
  currentUpdate: Extract<TraceEvent, { kind: 'update' }> | null = null;
  nestedAppendDuringUpdate = false;

  private templateLabels = new Map<object, string>();

  constructor(readonly root: NodeLike) {}

  /** Templates compiled at run time have no module name, so they are numbered in the order they first run. */
  labelFor(meta: { moduleName?: string }): string {
    let label = this.templateLabels.get(meta);
    if (label === undefined) {
      label = `template ${this.templateLabels.size + 1}`;
      this.templateLabels.set(meta, label);
    }
    return label;
  }

  dom(): DomNode {
    return describeNode(this.root, this.nodeIds);
  }

  updating(): UpdatingNode[] {
    return (this.rootUpdating ?? []).map((opcode) =>
      this.describeOpcode(opcode),
    );
  }

  describeOpcode(opcode: OpcodeLike): UpdatingNode {
    const fields: Record<string, Value> = {};

    for (const [key, value] of Object.entries(opcode)) {
      if (key === 'children' || typeof value === 'function') continue;
      if (isNode(value)) {
        fields[key] = {
          type: 'node',
          text: `node #${this.nodeIds.get(value)}`,
        };
      } else if (value === null || typeof value !== 'object') {
        fields[key] = describeValue(value, this);
      }
    }

    const described: UpdatingNode = {
      id: this.opcodeIds.get(opcode),
      name: opcode.constructor.name,
      fields,
    };

    if (Array.isArray(opcode.children)) {
      described.children = opcode.children.map((child) =>
        this.describeOpcode(child),
      );
    }

    return described;
  }
}

function install(): void {
  if (installed) return;
  installed = true;

  if (!APPEND_OPCODES.debugBefore || !APPEND_OPCODES.debugAfter) {
    throw new Error(
      'The VM debug hooks are missing. The trace must run through the Ember repo Vite config, which enables @glimmer/local-debug-flags.',
    );
  }

  const debugBefore = APPEND_OPCODES.debugBefore;
  const debugAfter = APPEND_OPCODES.debugAfter;

  APPEND_OPCODES.debugBefore = (snapshot, opcode) => {
    const active = recording;

    if (active) {
      active.context ??= snapshot.context;
      active.rootUpdating ??=
        (snapshot.stacks.updating[0] as OpcodeLike[] | undefined) ?? null;

      // An updating opcode is about to re-run part of the append program. Record the
      // state it left behind (for example a cleared block) before the first append step.
      if (active.currentUpdate && !active.nestedAppendDuringUpdate) {
        active.nestedAppendDuringUpdate = true;
        active.currentUpdate.dom = active.dom();
        active.currentUpdate.updating = active.updating();
      }

      const address = snapshot.registers[0] - opcode.size;
      const disassembled = debugOp(
        snapshot.context.program,
        opcode,
        snapshot.template,
      );
      active.executed.add(address);

      if (!active.blockAt.has(address) && snapshot.template) {
        active.blockAt.set(address, active.labelFor(snapshot.template));
        active.metaAt.set(address, snapshot.template);
      }

      active.pendingAppend = {
        kind: 'append',
        address,
        name: disassembled.name,
        operands: describeOperands(disassembled.params, active),
        machine: opcode.isMachine === 1 || opcode.isMachine === true,
        state: emptyState(),
        dom: { id: 0, type: 'element', name: 'div', children: [] },
        updating: [],
      };
    }

    return debugBefore(snapshot, opcode);
  };

  APPEND_OPCODES.debugAfter = (snapshot, pre) => {
    debugAfter(snapshot, pre);

    const active = recording;
    const event = active?.pendingAppend;

    if (active && event) {
      active.pendingAppend = null;
      event.state = describeState(snapshot, active);
      event.dom = active.dom();
      event.updating = active.updating();
      active.events.push(event);
    }
  };

  const originalTry = UpdatingVM.prototype.try;
  const originalGoto = UpdatingVM.prototype.goto;
  const originalThrow = UpdatingVM.prototype.throw;
  const wrapped = new WeakSet<object>();

  // The update VM has no per-opcode hook. Every list of updating opcodes passes
  // through `try` before it runs, so each opcode is wrapped there.
  UpdatingVM.prototype.try = function (ops, handler) {
    for (const opcode of ops as OpcodeLike[]) {
      if (wrapped.has(opcode)) continue;
      wrapped.add(opcode);

      const evaluate = opcode.evaluate;

      opcode.evaluate = function (vm) {
        const active = recording;
        if (!active) return evaluate.call(this, vm);

        const event: Extract<TraceEvent, { kind: 'update' }> = {
          kind: 'update',
          id: active.opcodeIds.get(opcode),
          name: opcode.constructor.name,
          outcome: 'ran',
          before: active.describeOpcode(opcode).fields,
          after: {},
          dom: { id: 0, type: 'element', name: 'div', children: [] },
          updating: [],
        };

        active.events.push(event);
        active.currentUpdate = event;
        active.nestedAppendDuringUpdate = false;

        try {
          evaluate.call(this, vm);
        } finally {
          const reran = active.nestedAppendDuringUpdate;
          active.currentUpdate = null;
          active.nestedAppendDuringUpdate = false;
          event.after = active.describeOpcode(opcode).fields;

          if (reran) {
            active.events.push({
              kind: 'update-end',
              id: event.id,
              name: event.name,
              dom: active.dom(),
              updating: active.updating(),
            });
          } else {
            event.dom = active.dom();
            event.updating = active.updating();
          }
        }
      };
    }

    return originalTry.call(this, ops, handler);
  };

  UpdatingVM.prototype.goto = function (index) {
    if (recording?.currentUpdate)
      recording.currentUpdate.outcome = 'skipped-ahead';
    return originalGoto.call(this, index);
  };

  UpdatingVM.prototype.throw = function () {
    if (recording?.currentUpdate)
      recording.currentUpdate.outcome = 'reran-block';
    return originalThrow.call(this);
  };
}

export function recordScenario(
  component: object,
  description: ScenarioDescription,
  info: ScenarioInfo,
): Fixture {
  install();

  const document = createHTMLDocument();
  const element = document.createElement('div') as unknown as NodeLike;
  const active = new Recording(element);
  const phases: Phase[] = [];

  function recordPhase(
    label: string,
    kind: Phase['kind'],
    work: () => void,
  ): void {
    const start = active.events.length;
    const revisionBefore = valueForTag(CURRENT_TAG);

    recording = active;
    try {
      work();
    } finally {
      recording = null;
    }

    phases.push({
      label,
      kind,
      revisionBefore,
      revisionAfter: valueForTag(CURRENT_TAG),
      events: active.events.slice(start),
      dom: active.dom(),
      updating: active.updating(),
    });
  }

  let result: { destroy(): void } | undefined;

  // Each argument is held in its own tracked value, so that changing one causes an
  // update in the same way a parent component's tracked state would.
  const values = new Map(
    Object.entries(description.args).map(([name, value]) => [
      name,
      tracked(value),
    ]),
  );
  const args: Record<string, unknown> = {};

  for (const [name, value] of values) {
    Object.defineProperty(args, name, {
      enumerable: true,
      get: () => value.value,
    });
  }

  // Development builds record extra updating opcodes for the Ember Inspector's render
  // tree. Production builds do not, so they are turned off to match what users run.
  ENV._DEBUG_RENDER_TREE = false;

  recordPhase('Initial render', 'render', () => {
    run(() => {
      result = renderComponent(component, {
        // A cursor target, because `renderComponent` clears a plain element with a
        // browser-only method.
        into: { element, nextSibling: null } as never,
        env: { document },
        args,
        owner: {},
      });
    });
  });

  for (const update of description.updates ?? []) {
    const changes = Object.entries(update).map(([name, next]) => {
      const value = values.get(name);
      if (!value)
        throw new Error(
          `The update changes @${name}, which is not one of the arguments.`,
        );
      return { name, value, next };
    });

    const label = changes
      .map(
        ({ name, value, next }) =>
          `@${name} changes from ${formatValue(value.value)} to ${formatValue(next)}`,
      )
      .join(' and ');

    // `run` opens a run loop and flushes it on exit, so the re-render happens inside this call.
    recordPhase(label, 'update', () =>
      run(() => {
        for (const { value, next } of changes) value.value = next;
      }),
    );
  }

  const { regions, instructions } = disassemble(active);

  run(() => result?.destroy());

  return {
    id: info.id,
    title: description.title,
    sources: info.sources,
    args: Object.fromEntries(
      Object.entries(description.args).map(([name, value]) => [
        name,
        formatValue(value),
      ]),
    ),
    ember: info.ember,
    regions,
    instructions,
    phases,
  };
}

/** Formats a value the way it would be written in JavaScript source. */
function formatValue(value: unknown): string {
  return typeof value === 'string' ? `'${value}'` : String(value);
}

function disassemble(active: Recording): {
  regions: ProgramRegion[];
  instructions: Instruction[];
} {
  const context = active.context;
  if (!context)
    throw new Error('No opcode ran, so there is no program to disassemble.');

  const program = context.program;
  const heap = program.heap;
  // In debug mode the handle table stores a start and an end address for each handle.
  const table = heap.handleTable as number[];
  const stdlib = context.stdlib;
  const stdlibNames = new Map<number, string>([
    [stdlib.main, 'stdlib: main'],
    [stdlib['trusting-append'], 'stdlib: trusting-append'],
    [stdlib['cautious-append'], 'stdlib: cautious-append'],
    [
      stdlib['trusting-non-dynamic-append'],
      'stdlib: trusting-non-dynamic-append',
    ],
    [
      stdlib['cautious-non-dynamic-append'],
      'stdlib: cautious-non-dynamic-append',
    ],
  ]);

  const regions: ProgramRegion[] = [];
  const instructions: Instruction[] = [];

  for (let handle = 0; handle + 1 < table.length; handle += 2) {
    const start = table[handle];
    const end = table[handle + 1];
    if (start === undefined || end === undefined) continue;

    let label = stdlibNames.get(handle) ?? null;
    let meta: unknown = null;
    let executed = false;

    for (let address = start; address < end; address++) {
      label ??= active.blockAt.get(address) ?? null;
      meta ??= active.metaAt.get(address) ?? null;
      executed ||= active.executed.has(address);
    }

    // The VM's debug trace only knows about templates that the VM compiled itself.
    // The root template is compiled by the renderer before the VM starts, so it is
    // the one executed region that has no metadata.
    label ??= executed ? 'root template' : 'not executed';

    regions.push({
      handle,
      start,
      end,
      label,
      shared: stdlibNames.has(handle),
      executed,
    });

    let address = start;
    while (address < end) {
      const opcode = program.opcode(address);
      const size = opcode.size as number;
      const disassembled = debugOp(program, opcode, meta as never);

      instructions.push({
        address,
        size,
        raw: Array.from(
          { length: size },
          (_, index) => heap.getbyaddr(address + index) as number,
        ),
        name: disassembled.name,
        operands: describeOperands(disassembled.params, active),
        machine: opcode.isMachine === 1 || opcode.isMachine === true,
      });

      address += size;
    }
  }

  return { regions, instructions };
}

function describeOperands(
  params: Record<string, { type: string; value: unknown }>,
  active: Recording,
): Record<string, Value> {
  const operands: Record<string, Value> = {};
  for (const [name, param] of Object.entries(params)) {
    operands[name] = {
      ...describeValue(param.value, active),
      operandType: param.type,
    };
  }
  return operands;
}

function describeState(snapshot: any, active: Recording): VmState {
  const registers = {} as Registers;
  REGISTER_NAMES.forEach((name, index) => {
    registers[name] = describeValue(snapshot.registers[index], active);
  });

  const cursor = snapshot.elements.cursors.at(-1);

  return {
    registers,
    stack: (snapshot.stack as unknown[]).map((value) =>
      describeValue(value, active),
    ),
    scope: (snapshot.scope as unknown[]).map((value) =>
      describeValue(value, active),
    ),
    constructing: snapshot.elements.constructing
      ? describeNode(snapshot.elements.constructing, active.nodeIds)
      : null,
    cursor: cursor
      ? {
          parent: active.nodeIds.get(cursor.element),
          nextSibling: cursor.nextSibling
            ? active.nodeIds.get(cursor.nextSibling)
            : null,
        }
      : null,
  };
}

function emptyState(): VmState {
  return {
    registers: {} as Registers,
    stack: [],
    scope: [],
    constructing: null,
    cursor: null,
  };
}

function isNode(value: unknown): value is NodeLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as NodeLike).nodeType === 'number'
  );
}

function describeNode(node: NodeLike, ids: Ids): DomNode {
  const id = ids.get(node);

  if (node.nodeType === 3)
    return { id, type: 'text', value: node.nodeValue ?? '' };
  if (node.nodeType === 8)
    return { id, type: 'comment', value: node.nodeValue ?? '' };

  const children: DomNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    children.push(describeNode(child, ids));
  }

  const described: DomNode = {
    id,
    type: 'element',
    name: node.nodeName.toLowerCase(),
    children,
  };
  const attributes = Array.from(node.attributes ?? []).map(
    (attribute) => [attribute.name, attribute.value] as [string, string],
  );
  if (attributes.length > 0) described.attributes = attributes;

  return described;
}

/**
 * A short description of a value on the VM stack, in a register or in a scope slot.
 * References are never evaluated here, because reading one has side effects on tracking.
 */
function describeValue(value: unknown, active: Recording): Value {
  if (value === undefined) return { type: 'primitive', text: 'undefined' };
  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return { type: 'primitive', text: String(value) };
  }
  if (typeof value === 'string')
    return { type: 'primitive', text: JSON.stringify(value) };
  if (typeof value === 'function')
    return { type: 'function', text: value.name || 'anonymous' };
  if (typeof value !== 'object')
    return { type: 'primitive', text: String(value) };

  if (REFERENCE in value) {
    const reference = value as {
      tag: unknown;
      lastValue?: unknown;
      debugLabel?: string;
    };
    const described: Value = {
      type: 'reference',
      text: reference.debugLabel ?? 'reference',
      constant: reference.tag === CONSTANT_TAG,
    };
    // `tag` is null until the reference has been read at least once.
    if (reference.tag !== null)
      described.cached = describeValue(reference.lastValue, active).text;
    return described;
  }

  if (isNode(value))
    return { type: 'node', text: `node #${active.nodeIds.get(value)}` };

  if (Array.isArray(value)) {
    return {
      type: 'array',
      text: `[${value.map((item) => describeValue(item, active).text).join(', ')}]`,
    };
  }

  const record = value as Record<string, unknown>;

  if (
    'definition' in record &&
    'manager' in record &&
    'capabilities' in record
  ) {
    return { type: 'component-instance', text: 'component instance' };
  }
  if ('compilable' in record && 'manager' in record) {
    return { type: 'component-definition', text: 'component definition' };
  }

  return { type: 'object', text: value.constructor?.name ?? 'Object' };
}
