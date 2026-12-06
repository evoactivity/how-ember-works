import { module, test } from 'qunit';

import type { DomNode, Fixture, UpdatingNode } from '#app/traces/fixture.ts';

const modules = import.meta.glob<{ default: Fixture }>(
  '../../app/traces/*.json',
  {
    eager: true,
  },
);
const fixtures = Object.values(modules).map((loaded) => loaded.default);

function collectNodeIds(node: DomNode, ids: number[] = []): number[] {
  ids.push(node.id);
  for (const child of node.children ?? []) collectNodeIds(child, ids);
  return ids;
}

function collectOpcodeIds(nodes: UpdatingNode[], ids: number[] = []): number[] {
  for (const node of nodes) {
    ids.push(node.id);
    collectOpcodeIds(node.children ?? [], ids);
  }
  return ids;
}

function findGapsInRegions(fixture: Fixture): string[] {
  const problems: string[] = [];

  for (const region of fixture.regions) {
    let address = region.start;

    for (const instruction of fixture.instructions) {
      if (
        instruction.address < region.start ||
        instruction.address >= region.end
      )
        continue;

      if (instruction.address !== address) {
        problems.push(`${region.label}: expected an instruction at ${address}`);
      }
      if (instruction.raw.length !== instruction.size) {
        problems.push(
          `${region.label}: wrong word count at ${instruction.address}`,
        );
      }
      address = instruction.address + instruction.size;
    }

    if (address !== region.end)
      problems.push(`${region.label}: does not end at ${region.end}`);
  }

  return problems;
}

function findExecutedInstructionProblems(fixture: Fixture): {
  checked: number;
  problems: string[];
} {
  const byAddress = new Map(
    fixture.instructions.map((instruction) => [
      instruction.address,
      instruction,
    ]),
  );
  const problems: string[] = [];
  let checked = 0;

  for (const phase of fixture.phases) {
    for (const event of phase.events) {
      if (event.kind !== 'append') continue;
      checked++;

      const instruction = byAddress.get(event.address);
      if (
        instruction?.name !== event.name ||
        instruction.machine !== event.machine
      ) {
        problems.push(
          `${event.name} at ${event.address} does not match the program`,
        );
      }

      const region = fixture.regions.find(
        (candidate) =>
          event.address >= candidate.start && event.address < candidate.end,
      );
      if (!region?.executed) {
        problems.push(
          `${event.name} at ${event.address} is outside the executed regions`,
        );
      }
    }
  }

  return { checked, problems };
}

function findUpdatesOfUnrecordedOpcodes(fixture: Fixture): string[] {
  const recorded = new Set<number>();
  const problems: string[] = [];

  for (const phase of fixture.phases) {
    for (const event of phase.events) {
      if (event.kind === 'update' && !recorded.has(event.id)) {
        problems.push(
          `${event.name} #${event.id} was evaluated before it was recorded`,
        );
      }

      for (const id of collectOpcodeIds(event.updating)) recorded.add(id);
    }
  }

  return problems;
}

function findSnapshotsWithDuplicateNodeIds(fixture: Fixture): string[] {
  const problems: string[] = [];

  for (const phase of fixture.phases) {
    const snapshots = [phase.dom, ...phase.events.map((event) => event.dom)];

    for (const snapshot of snapshots) {
      const ids = collectNodeIds(snapshot);
      if (new Set(ids).size !== ids.length) problems.push(phase.label);
    }
  }

  return problems;
}

function collectOpcodeNames(
  nodes: UpdatingNode[],
  names: string[] = [],
): string[] {
  for (const node of nodes) {
    names.push(node.name);
    collectOpcodeNames(node.children ?? [], names);
  }
  return names;
}

module('Unit | trace fixtures', function () {
  test('there is at least one fixture', function (assert) {
    assert.true(fixtures.length > 0);
  });

  for (const fixture of fixtures) {
    module(fixture.id, function () {
      test('it records which Ember commit it came from', function (assert) {
        assert.true(fixture.ember.version.length > 0);
        assert.true(/^[0-9a-f]{10}$/.test(fixture.ember.commit));
      });

      test('instructions fill each region with no gaps', function (assert) {
        assert.deepEqual(findGapsInRegions(fixture), []);
      });

      test('the first phase is the initial render and the rest are updates', function (assert) {
        assert.deepEqual(
          fixture.phases.map((phase) => phase.kind),
          ['render', ...fixture.phases.slice(1).map(() => 'update')],
        );
      });

      test('every executed instruction matches the program and is in an executed region', function (assert) {
        const { checked, problems } = findExecutedInstructionProblems(fixture);

        assert.true(checked > 0, `${checked} instructions were executed`);
        assert.deepEqual(problems, []);
      });

      test('every evaluated updating opcode was recorded by an earlier render', function (assert) {
        assert.deepEqual(findUpdatesOfUnrecordedOpcodes(fixture), []);
      });

      test('it has none of the updating opcodes that only development builds record', function (assert) {
        const developmentOnly = fixture.phases
          .flatMap((phase) => collectOpcodeNames(phase.updating))
          .filter((name) => name.startsWith('DebugRenderTree'));

        assert.deepEqual(developmentOnly, []);
      });

      test('node ids are unique within every snapshot', function (assert) {
        assert.deepEqual(findSnapshotsWithDuplicateNodeIds(fixture), []);
      });

      test('every update phase moves the revision counter forward', function (assert) {
        const stalled = fixture.phases
          .slice(1)
          .filter((phase) => phase.revisionAfter <= phase.revisionBefore)
          .map((phase) => phase.label);

        assert.deepEqual(stalled, []);
      });
    });
  }
});
