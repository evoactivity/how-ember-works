/**
 * The shape of a recorded trace. The generator in this folder writes these as JSON
 * and the site's VM stepper replays them.
 */

export interface Fixture {
  id: string;
  title: string;
  /**
   * The component files, exactly as written. This is the code the site shows.
   * The first is the component that was rendered. The rest are the components it imports.
   */
  sources: { name: string; code: string }[];
  /** The arguments for the initial render, formatted as JavaScript source. */
  args: Record<string, string>;
  ember: { version: string; commit: string; date: string };
  /** Each compiled template, block or shared routine in the program heap. */
  regions: ProgramRegion[];
  /** Every instruction in the heap, including ones that never ran. */
  instructions: Instruction[];
  phases: Phase[];
}

export interface ProgramRegion {
  handle: number;
  start: number;
  /** One past the last address. */
  end: number;
  label: string;
  /** True for the routines every template shares, which are compiled when the renderer starts. */
  shared: boolean;
  /** False for code that was compiled but never reached, such as unused shared routines. */
  executed: boolean;
}

export interface Instruction {
  address: number;
  /** The number of 32-bit words: one header word plus one per operand. */
  size: number;
  raw: number[];
  name: string;
  operands: Record<string, Value>;
  /** Machine instructions are handled by the low-level VM. The rest go through the handler table. */
  machine: boolean;
}

export interface Phase {
  label: string;
  kind: 'render' | 'update';
  /** The global revision counter before and after the phase. */
  revisionBefore: number;
  revisionAfter: number;
  events: TraceEvent[];
  dom: DomNode;
  updating: UpdatingNode[];
}

export type TraceEvent =
  | {
      /** One instruction executed by the append VM. Every field describes the state after it ran. */
      kind: 'append';
      address: number;
      name: string;
      operands: Record<string, Value>;
      machine: boolean;
      state: VmState;
      dom: DomNode;
      updating: UpdatingNode[];
    }
  | {
      /** One updating opcode evaluated by the update VM. */
      kind: 'update';
      id: number;
      name: string;
      /**
       * `skipped-ahead` means the opcode jumped over the opcodes that follow it.
       * `reran-block` means it found a structural change, so the append VM re-ran one block.
       * In that case `dom` and `updating` are the state just before the re-run.
       */
      outcome: 'ran' | 'skipped-ahead' | 'reran-block';
      before: Record<string, Value>;
      after: Record<string, Value>;
      dom: DomNode;
      updating: UpdatingNode[];
    }
  | {
      /** Follows the append events that an updating opcode caused. */
      kind: 'update-end';
      id: number;
      name: string;
      dom: DomNode;
      updating: UpdatingNode[];
    };

export interface VmState {
  registers: Registers;
  /** The part of the evaluation stack that belongs to the current frame, from `fp` to `sp`. */
  stack: Value[];
  /** The slots of the current scope. Slot 0 is `this`. */
  scope: Value[];
  /** An element that has been created but not yet inserted. */
  constructing: DomNode | null;
  /** Where the next node will be inserted. */
  cursor: { parent: number; nextSibling: number | null } | null;
}

export type Registers = Record<
  'pc' | 'ra' | 'fp' | 'sp' | 's0' | 's1' | 't0' | 't1' | 'v0',
  Value
>;

export interface Value {
  type:
    | 'primitive'
    | 'reference'
    | 'node'
    | 'array'
    | 'function'
    | 'object'
    | 'component-instance'
    | 'component-definition';
  text: string;
  /** For references: true when the value can never change, so no updating opcode is recorded. */
  constant?: boolean;
  /** For references: the last value read, if the reference has been read. */
  cached?: string;
  /** For instruction operands: the operand type from the VM's opcode metadata. */
  operandType?: string;
}

export interface DomNode {
  /** Stable for one node across every snapshot in a fixture. */
  id: number;
  type: 'element' | 'text' | 'comment';
  name?: string;
  value?: string;
  attributes?: [string, string][];
  children?: DomNode[];
}

export interface UpdatingNode {
  /** Stable for one opcode across every snapshot in a fixture. */
  id: number;
  name: string;
  fields: Record<string, Value>;
  children?: UpdatingNode[];
}
