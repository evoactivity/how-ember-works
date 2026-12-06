# Technical map

This file is the source of facts for the prose on the site. Every chapter must agree with it.

It describes Ember at commit `4c31bb5e03` (5 December 2026, version `7.6.0-alpha.1`) of `emberjs/ember.js`.
Paths are relative to that repository. `G/` is short for `packages/@glimmer/`.

Each fact has one of two sources.

- **Traced** means it was observed in a recorded run. The recordings are the fixtures in `app/traces`, made by `tools/trace/run.mjs`.
- **Read** means a research pass read it in the source and cited the file. Line numbers are given so that a claim can be checked again before it is published.

The site installs `ember-source` 7.4.2, which is older than this commit. Two areas differ in 7.4.2 and are marked below. They are route rendering (section 8) and block re-runs (section 5).

## 1. The pipeline in one page

1. **Build time.** A template is parsed and encoded as the wire format, which is a compact JSON array. No bytecode is sent to the browser. (Read)
2. **First use.** Each template or block is compiled, the first time it runs, into 32-bit words in one shared `Int32Array` called the heap. (Traced)
3. **First render.** The append VM executes those words. It creates real DOM nodes directly. While it runs it records a second program made of updating opcodes, which covers only the dynamic parts. (Traced)
4. **State change.** Writing a tracked value increments one global revision counter and schedules a render through the run loop. No subscriber is notified, because there are no subscriber lists. (Read, and the revision change is traced)
5. **Update.** The update VM walks the recorded program from the root. Each component is guarded by one tag check and is skipped whole when nothing it read has changed. A changed `{{#if}}` or `{{#each}}` re-runs the append VM for that block only. (Traced)
6. **Boot.** `Application` builds a registry and a container, the router resolves routes and models, and each route template is rendered as a component through nested outlets. (Read)

## 2. Template to wire format (build time)

- **Parse.** `preprocess()` runs the vendored Handlebars parser and `simple-html-tokenizer` together and produces ASTv1. Ember's AST plugins run on that tree. (`G/syntax/lib/parser/tokenizer-event-handlers.ts:740-797`)
- **Normalise.** `normalize()` produces ASTv2. It decides which tags are components, allocates symbols, and records free variables. (`G/syntax/lib/v2/normalize.ts:37-66`)
- **A tag is a component** when it starts with `@`, is `this`, is a binding in scope, or starts with an uppercase letter. (`normalize.ts:796-860`)
- **Symbol 0 is always `this`.** Named arguments and blocks share the same symbol list. (`G/syntax/lib/symbol-table.ts:72-75`)
- **Encode.** Two compiler passes produce `[statements, symbols, upvars]`. (`G/compiler/lib/compiler.ts:82-101`, `G/compiler/lib/passes/2-encoding/index.ts`)
- **There are 42 wire-format opcodes.** (`G/wire-format/lib/opcodes.ts:46-89`)
- **Common names become numbers.** The attributes `class, id, value, name, type, style, href` are 0 to 6 and the tags `div, span, p, a` are 0 to 3. (`G/wire-format/lib/well-known.ts`)
- **What ships** is a JavaScript object with `id`, `block` as a JSON string, `moduleName`, an optional `scope` function and `isStrictMode`. It is passed to `createTemplateFactory`. (`G/compiler/lib/compiler.ts:121-161`)
- **`block` stays a string** until the template is first used. `templateFactory` calls `JSON.parse` once and caches one template per owner. (`G/opcode-compiler/lib/template.ts`)
- **`scope` is why the output is JavaScript.** In a template tag file it returns the values the template uses from the surrounding module, for example `()=>({Foo})`.

Real output for `<h1 class={{this.cls}}>{{@title}}</h1>` in strict mode:

```
[
  [
    [10, "h1"],                  // OpenElement
    [15, 0, [30, 0, ["cls"]]],   // DynamicAttr, 0 is "class", value is symbol 0 (this) then path "cls"
    [12],                        // FlushElement
    [1, [30, 1]],                // Append symbol 1 (@title)
    [13]                         // CloseElement
  ],
  ["@title"],
  []
]
```

### Keywords and resolution

- **Strict mode (template tag).** Components, helpers and modifiers are JavaScript values in scope. The wire format refers to them by index into `scope()` with `GetLexicalSymbol`. No lookup by name happens. (`G/opcode-compiler/lib/opcode-builder/helpers/resolution.ts`)
- **Loose mode.** Names are stored as upvars and resolved through Ember's resolver when the template is compiled in the browser. (`packages/@ember/-internals/glimmer/lib/resolver.ts:137-284`)
- **Built-in keywords.** `array, eq, element, and, fn, hash, neq, gt, gte, lt, lte, not, on, or` need no import in strict mode. An AST plugin turns each one into a real import at build time. `on` comes from `@ember/modifier` and the rest from `@ember/helper`. (`packages/@ember/template-compiler/lib/plugins/auto-import-builtins.ts:38-69`)
- **`{{action}}` is gone.** It is no longer a keyword and its transform was deleted.
- **`{{outlet}}`** is rewritten to `{{component (-outlet @outlet)}}`. (`packages/@ember/template-compiler/lib/plugins/transform-wrap-mount-and-outlet.ts:47-65`)

### History worth one sidebar

Sending bytecode to the browser was built for Glimmer.js in 2017 as "binary templates" (`@glimmer/bundle-compiler`, `.gbx` files). It never shipped in Ember. Chris Garrett explained why in August 2020. It needed every component resolved at build time, which Ember did not allow then. CDNs did not want to host an unknown binary format. JSON parsing was already fast and Brotli compressed the wire format well. The bundle compiler is not in the repository today.

Sources: the Ember blog post "Glimmer.js Progress Report" (10 October 2017) and the forum thread "What is the current state of more advanced Glimmer VM features?" (11 August 2020).

## 3. Wire format to bytecode (in the browser)

- **Compilation is lazy.** A template compiles the first time it is rendered. A nested block compiles the first time it runs, through the `CompileBlock` instruction. A branch that is never taken is never compiled. (Traced in `toggle`. `G/opcode-compiler/lib/compilable-template.ts`)
- **The heap** is one `Int32Array` of 1,048,576 words (4 MiB). It grows by one page with a full copy. Memory is never reclaimed. (`G/program/lib/program.ts:11, 27-39`)
- **One heap and one constants pool per renderer.** (`packages/@ember/-internals/glimmer/lib/base-renderer.ts:453-466`)
- **An instruction** is one header word followed by 0 to 3 operand words.

  | Bits of the header | Meaning       |
  | ------------------ | ------------- |
  | 0 to 7             | opcode number |
  | 8 to 9             | operand count |
  | 10                 | machine flag  |

  (`G/vm/lib/flags.ts`, `G/program/lib/opcode.ts:19-28`)

- **The constants pool** is a plain array with a map for deduplication. It starts as `[false, true, null, undefined, []]`. Strings, helper functions, component definitions and compilable blocks go in it. An operand refers to a constant by index. (`G/program/lib/constants.ts`)
- **Small integers are stored in the operand.** They are encoded as negative numbers, so `1` is stored as `-2`. (`G/constants/lib/immediate.ts`)
- **Jumps are relative.** A label operand is patched with the distance from the jumping instruction. (`G/opcode-compiler/lib/opcode-builder/encoder.ts`)
- **Every compiled block ends with `Return`.** (Traced)
- **Five shared routines** are compiled when the renderer is created. They are `main`, which sets up a root component, and four routines that append a dynamic value. In a debug build they fill addresses 0 to 345, so the first user template starts at 346. (Traced)
- **Capability flags shape the code.** When a component's layout is known at compile time, the compiler leaves out instructions its manager does not need. A template-only component has no `CreateComponent` and no `PushArgs`, and only the arguments its template reads are pushed. (Traced in `toggle`. `G/opcode-compiler/lib/opcode-builder/helpers/components.ts:194-376`)

There are 97 VM opcodes. Seven are machine instructions (0 to 6) and 90 are syscalls (16 to 112 with gaps). One of the 90, `ReifyU32`, has no handler. (`G/constants/lib/vm-ops.ts`, `G/constants/lib/syscall-ops.ts:96-186`)

## 4. The append VM

### Registers

| Register     | Use                                                                                 |
| ------------ | ----------------------------------------------------------------------------------- |
| `$pc`        | Address of the next instruction. `-1` means stop.                                   |
| `$ra`        | Return address.                                                                     |
| `$fp`        | Base of the current frame on the stack.                                             |
| `$sp`        | Top of the stack.                                                                   |
| `$s0`, `$s1` | Saved across calls. `$s0` holds the component being invoked.                        |
| `$t0`, `$t1` | Temporaries. `$t0` holds attributes waiting to be applied to a component's element. |
| `$v0`        | Return value of a helper.                                                           |

(`G/vm/lib/registers.ts`, `G/runtime/lib/vm/low-level.ts`)

### The loop

1. Read the instruction at `$pc` and advance `$pc` past it. (`low-level.ts:120-141`)
2. If the machine flag is set, run one of the seven built-in cases. Otherwise call the handler stored at that opcode number in a flat array. (`low-level.ts:160-181`, `G/runtime/lib/opcodes.ts:162-168`)
3. Stop when `$pc` is `-1`.

### The seven machine instructions

| Name            | Effect                                                       |
| --------------- | ------------------------------------------------------------ |
| `PushFrame`     | Push `$ra` and `$fp`, then point `$fp` at them.              |
| `PopFrame`      | Drop everything above the frame and restore `$ra` and `$fp`. |
| `InvokeVirtual` | Pop a handle from the stack and call it.                     |
| `InvokeStatic`  | Call the handle given as the operand.                        |
| `Jump`          | Relative jump.                                               |
| `Return`        | Set `$pc` to `$ra`.                                          |
| `ReturnTo`      | Set `$ra` to a given address.                                |

### What is on the stack

The stack holds references, not values. A reference is an object that can produce a value later and knows whether that value can change. `GetVariable` pushes the reference stored in a scope slot. `GetProperty` replaces a reference with a child reference for one key. Nothing is read until an instruction such as `AppendText` needs the value. (Traced. `G/reference/lib/reference.ts:153-246`)

### Scope

A scope is a flat array of slots. Slot 0 is `this`. Named arguments and block parameters use the slots after it. A child scope is a copy of the array. (`G/runtime/lib/scope.ts`)

### Building DOM

- **There is no virtual DOM.** Nodes are created with `createElement` and `createTextNode` and inserted at once.
- **A cursor** is a parent element plus the next sibling. Every insert goes before the cursor's next sibling. (`G/runtime/lib/vm/element-builder.ts`)
- **An element has three steps.** `OpenElement` creates it, attribute instructions set it up while it is detached, and `FlushElement` inserts it and moves the cursor inside it. `CloseElement` moves the cursor back out. (Traced)
- **A block** remembers its first and last node. That is how a block can later be removed or moved as one unit. A block that renders nothing gets an empty comment node so it still has a position. (Traced in `toggle`, where the hidden `{{#if}}` leaves `<!---->`)
- **Attribute or property.** For each dynamic attribute the VM decides once whether to set a property or an attribute. SVG always uses attributes. (`G/runtime/lib/vm/attributes/dynamic.ts`)

### A real trace

`<h1>Hello {{@name}}</h1>`, rendered as the root with `name` set to `'Ember'`. (Traced in `hello`)

```
   0  Main                         shared routine: set up the root component
   2  BeginComponentTransaction
   4  PushDynamicScope
   5  CreateComponent
   7  RegisterComponentDestructor
   9  GetComponentSelf
  11  VirtualRootScope
  13  SetVariable 0                bind `this`
  15  SetNamedVariables            bind @name
  17  Pop 1
  19  InvokeComponentLayout        call the template at 346
 346  OpenElement "h1"
 348  FlushElement
 349  Text "Hello "
 351  PushFrame
 352  GetVariable 1                push the reference for @name
 354  InvokeStatic 239             call the shared "append a value" routine
 239  Enter 1                      start a block that can be re-run
 241  ContentType                  push 2, meaning the value is a string
 242  JumpEq 341, 2
 341  Pop 1
 343  AppendText                   create the text node "Ember"
 344  Exit
 345  Return
 356  PopFrame
 357  CloseElement
 358  Return
  21  DidRenderLayout
  23  PopFrame
  24  PopScope
  25  PopDynamicScope
  26  CommitComponentTransaction
  27  Return
```

## 5. One render records the next

Executing the append program records updating opcodes as a side effect. This is the central idea of the site.

| Append instruction           | Updating opcode recorded                           | Only when                      |
| ---------------------------- | -------------------------------------------------- | ------------------------------ |
| `AppendText`                 | `DynamicTextContent`                               | the reference is not constant  |
| `DynamicAttr`                | `UpdateDynamicAttributeOpcode`                     | the reference is not constant  |
| `JumpUnless`, `AssertSame`   | `Assert`                                           | the reference is not constant  |
| `ContentType`                | `AssertFilter`                                     | the reference is not constant  |
| `Enter`                      | `TryOpcode`                                        | always                         |
| `EnterList`, `Iterate`       | `ListBlockOpcode`, `ListItemOpcode`                | the list is not empty          |
| `BeginComponentTransaction`  | `JumpIfNotModifiedOpcode`, `BeginTrackFrameOpcode` | always                         |
| `CommitComponentTransaction` | `EndTrackFrameOpcode`                              | always                         |
| `CreateComponent`            | `UpdateComponentOpcode`                            | the manager has an update hook |
| `Modifier`                   | `UpdateModifierOpcode`                             | the render is interactive      |

(`G/runtime/lib/compiled/opcodes/*.ts`)

- **Static content records nothing.** `Text`, `OpenElement`, `StaticAttr` and anything driven by a constant reference leave no trace in the updating program. (Traced)
- **The updating program is a tree of JavaScript objects**, not bytecode. `TryOpcode` and the list opcodes each own a list of children.
- **The whole updating program for the heading above is four opcodes plus two children.** (Traced in `hello`)

  ```
  JumpIfNotModifiedOpcode
  BeginTrackFrameOpcode
  TryOpcode
    AssertFilter          has the content type changed?
    DynamicTextContent    write the new string into the saved text node
  EndTrackFrameOpcode
  ```

- **Development builds record more.** Two extra opcodes per component feed the Ember Inspector's render tree. The fixtures turn them off to match production.

### `{{#if}}`

- The condition and the branches are compiled between `Enter` and `Exit`. `Enter` saves the address, the scope and the top stack values in a closure and records a `TryOpcode`. `JumpUnless` records an `Assert` holding the last value of the condition. (`G/opcode-compiler/lib/opcode-builder/helpers/conditional.ts:134-225`)
- On update, `Assert` compares the new value with the last one. If it changed, the `TryOpcode` destroys what the block created, clears its DOM nodes, and runs a new append VM from the saved closure into the same position. (`G/runtime/lib/vm/update.ts:157-198`)
- **Traced in `toggle`.** Setting `show` to `false` re-runs three instructions (`JumpUnless`, `Exit`, `Return`) and leaves an empty comment. Setting it back to `true` re-runs sixteen.
- In 7.4.2 the re-run also built a `RenderResult` object. At this commit it uses `executeBlock` and does not.

### `{{#each}}`

- Each item is its own re-runnable block, stored by key. Keys are `@identity` by default, or `@index`, `@key`, or a property path. (`G/reference/lib/iterable.ts`)
- On update the list opcode walks the new items once. An item with a known key is retained or moved, and its DOM nodes are moved as a unit. A new key runs a new append VM for that item. Old keys that were not seen are destroyed and removed. (`update.ts:276-349, 367-445`)
- Retaining or moving an item does not re-run its body. The item's value reference is updated and its own updating opcodes pick up the change.
- A list changing between empty and not empty re-runs the whole block.
- Not yet traced. A list scenario is still to be written.

## 6. Reactivity

### Tags and revisions

- **One global counter**, `$REVISION`, starts at 1. (`G/validator/lib/validators.ts`)
- **A tag** stores the revision at which it last changed. Dirtying a tag sets it to `++$REVISION` and calls `scheduleRevalidate()`. That is the whole write path. (`validators.ts:212-235`)
- **Reading** a tracked value adds its tag to the current tracking frame. (`G/validator/lib/tracking.ts:333-337`)
- **A combined tag** reports the highest revision among the tags it contains.
- **A cache is stale** when the revision it saved is lower than its tag's current revision. `validateTag(tag, snapshot)` is `snapshot >= tag[COMPUTE]()`. (`validators.ts:71-73`)
- **Dependencies are found again on every recompute**, so a value that is read only on one branch of a condition is tracked correctly without any declaration.
- **Tags are stored per object and key** in a `WeakMap`. A property that was never read while tracking has no tag, so writing it does not move the counter and does not schedule a render. (`G/validator/lib/meta.ts:20-44`)

### `tracked`

- **`@tracked` on a field** consumes the tag on get and dirties it on set. By default a set always dirties, even with an equal value. (`packages/@ember/-internals/metal/lib/tracked.ts:339-364`)
- **`@tracked({ equals })`** makes the setter return early when `equals(current, next)` is true. Nothing is dirtied and nothing is scheduled. This implements RFC 1071 and shipped in 7.3.0. (`tracked.ts:351-364`)
- **`tracked(value, options)`** outside a class returns a `TrackedValue`. It is read with `.value` or `.get()` and written with `.value =`, `.set()` or `.update(fn)`. Its `equals` defaults to `Object.is`. (`G/validator/lib/tracked-value.ts`)
- **`@cached`** stores a getter's result with the tag of everything it read. A plain getter is not cached and runs each time something stale reads it. (`packages/@ember/-internals/metal/lib/cached.ts`)
- **Tracked collections** (`trackedArray`, `trackedObject`, `trackedMap`, `trackedSet` and the weak variants) are proxies with one tag per key. Their `equals` defaults to `Object.is`. (`packages/@ember/reactive/collections.ts`)
- **There is no public effect primitive.**
- **Writing a value after it was read in the same render** throws in development with "You attempted to update … but it had already been used previously in the same computation". Production builds do not check. (`G/validator/lib/debug.ts`)

### From a write to a DOM update

1. The setter dirties the tag. `$REVISION` goes up by one for each tag dirtied. (Traced. In `hello` it goes from 5 to 6. The fixtures hold each argument in a standalone `tracked()` value, which has one tag.)
2. `scheduleRevalidate()` is `_backburner.ensureInstance()`. If no run loop is open, one is started and its flush is queued as a microtask. (`packages/@ember/-internals/glimmer/lib/environment.ts:23-25`)
3. When a run loop begins, every renderer schedules `revalidate` in the `render` queue. The queues run in the order `actions`, `routerTransitions`, `render`, `afterRender`, `destroy`. (`base-renderer.ts:381-383, 546-550`, `packages/@ember/runloop/index.ts:72-86`)
4. `revalidate` returns at once if no tag has been dirtied since the last render. Otherwise it re-renders every root. (`base-renderer.ts:393-402`)
5. The update VM walks the root's updating opcodes. (`G/runtime/lib/vm/update.ts:48-87`)
6. Each component starts with a `JumpIfNotModifiedOpcode`. If the tag of everything read inside that component is still valid, the VM jumps past the whole component, including the components inside it. (Traced in `toggle`. `G/runtime/lib/compiled/opcodes/vm.ts:286-310`)
7. Inside a component that is not skipped, each dynamic opcode checks its own reference. `DynamicTextContent` writes `textNode.nodeValue` only if the string changed. (Traced. `G/runtime/lib/vm/content/text.ts:14-35`)
8. Many writes in one tick produce one render pass.
9. When the run loop ends, it starts another if any renderer is still invalid. After 1000 rounds it throws "infinite rendering invalidation detected". (`base-renderer.ts:557-572`)

### What does not run on an update

- The component's constructor. It runs once, when `CreateComponent` executes.
- The template's append instructions, unless an `Assert` finds a structural change.
- Any tree diff. Each dynamic opcode compares one value.
- Helpers and `@cached` getters whose tags are still valid.

### Honest limits

- **The update is a top-down walk.** A tag has no link to the DOM nodes that depend on it.
- **Skipping is per component.** `{{#if}}` and `{{#each}}` blocks have no guard of their own. (`beginCacheGroup` has one caller, `G/runtime/lib/compiled/opcodes/component.ts:482`)
- **Every ancestor of a change is walked**, because a child's tag is included in its parent's tag.
- **The revision counter is global.** Dirtying any tag that exists makes every renderer walk its roots, even if nothing on screen depends on it.
- **`@cached` cannot stop a change spreading** when its result is unchanged, because staleness is decided by tags and not by values.

## 7. Components

- **A component manager** tells the VM how to create a component, what `this` is in its template, and how to destroy it. It is attached to a class with `setComponentManager`, and found by walking the prototype chain. (`G/manager/lib/internal/api.ts`, `G/manager/lib/public/component.ts`)
- **A template** is attached with `setComponentTemplate`, in a `WeakMap`. (`G/manager/lib/public/template.ts`)
- **Capabilities** are a bitmask the compiler reads to decide which instructions to emit.
- **Glimmer components** are created with `new ComponentClass(owner, args)`. They have no update hook. (`packages/@glimmer/component/src/-private/ember-component-manager.ts:14-18, 48-57`)
- **Template-only components** have every capability off. No instance is created and `this` is `null`. (`G/runtime/lib/component/template-only.ts`)
- **Arguments are references.** The caller's reference is bound into the child's scope slot. `{{@name}}` in the child reads the parent's value directly, so the tag lands in the child's tracking frame. `this.args.name` in JavaScript reads the same reference through a proxy. (`G/runtime/lib/vm/arguments.ts`, `G/manager/lib/util/args-proxy.ts`)
- **Modifiers** are created while the element is built and installed when the transaction commits, after the DOM is in place. `{{on}}` calls `addEventListener` on the element directly. There is no synthetic event system for it. (`G/runtime/lib/environment.ts:50-96`, `G/runtime/lib/modifiers/on.ts`)
- **Teardown** follows a tree of destroyables. Each block and component is a child of the block that created it, so destroying a block destroys everything inside it. (`G/destroyable/index.ts:138-244`)
- **Classic components** (`@ember/component`) still exist and are deprecated until 8.0.0. They always take the slower dynamic invocation path.

Invoking a template-only child with one argument takes 20 instructions around the child's own template, 15 before it and 5 after. (Traced in `toggle`, addresses 346 to 381)

## 8. Boot to a rendered route

Route rendering was rewritten in 7.5 around a Route Manager API (RFC 1169). The description below is the new design. In 7.4.2 the same job was done by `OutletView` and an outlet component manager.

1. **The module script** calls `Application.create()`. `Engine.init` builds the registry and the resolver. (`packages/@ember/engine/index.ts:311-347`)
2. **The resolver** defaults to `StrictResolver`, which reads the `modules` field of the application. `./routes/posts/show.js` becomes the key `routes/posts/show` and answers the lookup `route:posts.show`. `./router.js` answers `router:main`. (`packages/@ember/engine/lib/strict-resolver.ts`)
3. **The registry** asks the resolver first and falls back to explicit registrations. **The container** creates instances and caches singletons. Each object gets its owner, stored under a symbol. (`packages/@ember/-internals/container/lib/`)
4. **`@service` is lazy.** The lookup happens the first time the property is read. (`packages/@ember/-internals/metal/lib/injected_property.ts:71-79`)
5. **When the DOM is ready**, initializers run, then the instance boots and runs instance initializers, then `startRouting()`. (`packages/@ember/application/index.ts:547-856`, `packages/@ember/application/instance.ts:98-127`)
6. **The router** recognises the URL and, for each route, looks up `route:<name>`, creates the controller, and runs `beforeModel`, `model` and `afterModel`. (`packages/@ember/-internals/routing/route-managers/classic/manager.ts:71-198`)
7. **The route's template** is looked up as `template:<name>`. If it is already a component it is used as it is. Otherwise it is wrapped so that `this` is the controller. (`classic/manager.ts:404-458`)
8. **`_setOutlets`** builds a chain of `OutletState` objects, one per route level, and calls `instance.renderRootComponent(new RootOutlet(...))`. (`packages/@ember/routing/router.ts:780-849`)
9. **`renderRootComponent`** looks up `renderer:-dom`, which creates the renderer with its heap, constants pool and shared routines, then calls the public `renderComponent`. (`instance.ts:145-151`, `base-renderer.ts:446-471`)
10. **The VM runs.** Each route level is a component that invokes the route template with `@model`, `@controller` and `@outlet`. `{{outlet}}` in that template renders the next level. (`packages/@ember/-internals/routing/route-managers/root-outlet.ts`, `classic/outlet-component.ts:64-70`)
11. **Each component** in a template goes through definition, `manager.create`, `getSelf`, lazy layout compile and invoke.
12. **The transaction commits.** Component `didCreate` hooks run, then modifiers install. (`G/runtime/lib/environment.ts:50-96`)
13. **The run loop ends** and `renderSettled()` resolves.

- **A route change** sets a new root outlet state and dirties one tag. The same update pass handles it. The same route keeps its component and re-renders in place. A different route is a different component, so the VM replaces it. (`root-outlet.ts:103-123, 250-273`)
- **A model change** is a tracked field on `OutletState`. (`outlet-state.ts:29-74`)

## 9. Server rendering and rehydration

- **The same append program runs on the server and the client.** Only the tree builder differs. (`packages/@ember/-internals/glimmer/lib/setup-registry.ts:24-31`)
- **The server builder** writes comment markers around every block: `<!--%+b:N%-->` to open and `<!--%-b:N%-->` to close, where N is the depth. It writes `%|%` between adjacent text nodes and `% %` for an empty one. (`G/node/lib/serialize-builder.ts`)
- **The rehydration builder** adopts existing nodes. `OpenElement` returns the element that is already there if the tag matches. `AppendText` reuses the text node and corrects its value if it differs. (`G/runtime/lib/vm/rehydrate-builder.ts`)
- **A mismatch** removes the nodes up to the end of the enclosing block and builds that part normally.
- **A non-interactive render** does not run modifiers, so no event listeners are added on the server.
- **This site is an example.** Its pages are rendered at build time by `vite-ember-ssr` and rehydrated in the browser.
- **Only the first render pass on the server writes markers.** When a block re-runs on the server, for example because tracked state changed after an awaited promise, the re-run uses the plain tree builder (`NewTreeBuilder.resume` in `G/runtime/lib/vm/update.ts`). Its output has no markers, and the browser then renders that part again beside the server's copy. This was observed while building this site's code blocks, on `ember-source` 7.4.2. The code blocks avoid it by loading the highlighter before the first render.
- **Rehydration removes what the template did not render.** Attributes the template does not set are removed from an adopted element, and child nodes the template does not create are cleared when the element closes (`willCloseElement` in `rehydrate-builder.ts`). A modifier that fills an empty element on the server therefore has its work removed in the browser. Observed on 7.4.2.
- **Raw HTML is adopted without being compared.** `__appendHTML` keeps the nodes between the server's `%glmr%` markers whatever the browser's value is. (`rehydrate-builder.ts`)

## 10. Strengths and weaknesses

**Strengths**

- Templates ship as compact data and one shared interpreter runs them all. Adding a template adds data, not code.
- Compilation is lazy, so unused branches cost nothing.
- Static content is free on update, because it records no updating opcode.
- A component whose inputs did not change is skipped with one comparison.
- A structural change re-runs one block, not the component around it.
- Writes are cheap. One counter increment, with no subscribers to notify.
- Dependencies need no declaration and cannot go out of date.
- Component code does not re-run on update.
- One program serves client rendering, server rendering and rehydration.

**Weaknesses**

- An interpreter has a cost per instruction. Invoking even a template-only component takes about twenty.
- The first render creates many small objects, including a reference for each dynamic value and a re-runnable block for each `{{value}}`.
- Updates walk from the root. They are not delivered straight to the affected node, as they are in a signals-based framework.
- A change deep in the tree makes every ancestor component re-check its own dynamic values.
- The interpreter cannot be tree-shaken, because a bundler cannot see which instructions a template uses.
- There are two execution models, bytecode for the first render and an object tree for updates, which makes the internals hard to follow.
- The VM's tracing tools are removed from published builds.

## 11. Open items before publication

- Trace a list scenario, an attribute scenario, a class-based Glimmer component with `{{on}}`, and a rehydration scenario.
- Read the wire format and bytecode examples from a recorded fixture, so they are not copied by hand.
- Check the "about twenty instructions" figure against a class-based component.
- Decide how to present the difference between this commit and 7.4.2 for route rendering.
- Operands that are handles differ between a debug build and a production build. In the fixtures `InvokeStatic` calls handle 8 for the append routine, because a debug build stores two table entries per handle. Decide whether to show these operands or explain them.
- The loose-mode resolution call sites, `{{mount}}`, and the rehydration builder internals were not re-read at this commit.
