import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type IUniform,
  type Scene,
} from 'three';

import {
  CELL_HEIGHT,
  CELL_WIDTH,
  HEAP_COLUMNS,
  HEAP_ROWS,
  formatAddress,
  getInstructionSize,
  packWords,
  type Heap,
} from '../heap.ts';
import {
  BACKDROP_FRAGMENT,
  BACKDROP_VERTEX,
  EMBERS_FRAGMENT,
  EMBERS_VERTEX,
  FLOOR_FRAGMENT,
  FLOOR_VERTEX,
  MAX_REGIONS,
  WALL_FRAGMENT,
  WALL_VERTEX,
} from './shaders.ts';
import { createGlyphAtlas, createLabel } from './textures.ts';

import type { StageFrame } from '../directors/types.ts';

/** The palette, as written in app/styles/tokens.css. */
export const COLORS = {
  /** The colour of empty space. Tone mapping darkens it to the page background, #0b0908. */
  fog: '#0b0908',
  surface: '#15110e',
  line: '#4a3e36',
  dormant: '#b0623a',
  ember: '#ff6b3d',
  amber: '#ffc56b',
};

const EMBER_COUNT = 900;
const WALL_WIDTH = HEAP_COLUMNS * CELL_WIDTH;
const WALL_HEIGHT = HEAP_ROWS * CELL_HEIGHT;

interface RegionLabel {
  mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The label of a template appears as its first cells are written. */
  appearsAt: number | null;
}

/**
 * Everything that exists in the machine: the heap wall, its reflection, the
 * floor in front of it and the sparks that rise from its base.
 */
export class World {
  private readonly shared: Record<string, IUniform>;
  private readonly wallUniforms: Record<string, IUniform>;
  private readonly embersUniforms: Record<string, IUniform>;
  private readonly labels: RegionLabel[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    scene: Scene,
    private readonly heap: Heap,
  ) {
    const dataRows = Math.max(1, Math.ceil(heap.words.length / HEAP_COLUMNS));
    const words = new DataTexture(
      packWords(heap.words, dataRows),
      HEAP_COLUMNS,
      dataRows,
      RGBAFormat,
      UnsignedByteType,
    );
    words.needsUpdate = true;

    const glyphs = createGlyphAtlas();
    const regions = Array.from({ length: MAX_REGIONS }, (_, index) => {
      const region = heap.regions[index];
      return region
        ? new Vector3(
            region.start,
            region.end,
            region.kind === 'shared' ? 1 : 2,
          )
        : new Vector3(0, 0, 0);
    });

    // These uniforms are the same object in every material, so one write updates them all.
    this.shared = {
      uRegions: { value: regions },
      uRegionCount: { value: Math.min(heap.regions.length, MAX_REGIONS) },
      uWriteHead: { value: heap.template.start },
      uTime: { value: 0 },
      uColorFog: { value: new Color(COLORS.fog) },
      uFogDensity: { value: 0.0036 },
      uColorSurface: { value: new Color(COLORS.surface) },
      uColorLine: { value: new Color(COLORS.line) },
      uColorDormant: { value: new Color(COLORS.dormant) },
      uColorEmber: { value: new Color(COLORS.ember) },
      uColorAmber: { value: new Color(COLORS.amber) },
    };

    this.wallUniforms = {
      ...this.shared,
      uWords: { value: words },
      uGlyphs: { value: glyphs },
      uGrid: { value: new Vector2(HEAP_COLUMNS, HEAP_ROWS) },
      uCellSize: { value: new Vector2(CELL_WIDTH, CELL_HEIGHT) },
      uDataRows: { value: dataRows },
      uProgramCounter: { value: -1 },
      uMarker: { value: 0 },
      uEmptyCells: { value: 0 },
      uProgramCounterSize: { value: 1 },
    };

    const wallGeometry = new PlaneGeometry(WALL_WIDTH, WALL_HEIGHT);
    const wall = new Mesh(
      wallGeometry,
      new ShaderMaterial({
        uniforms: { ...this.wallUniforms, uMirror: { value: 0 } },
        vertexShader: WALL_VERTEX,
        fragmentShader: WALL_FRAGMENT,
      }),
    );
    wall.position.set(WALL_WIDTH / 2, WALL_HEIGHT / 2, 0);

    // The reflection is the same wall turned upside down below the floor.
    const reflection = new Mesh(
      wallGeometry,
      new ShaderMaterial({
        uniforms: { ...this.wallUniforms, uMirror: { value: 1 } },
        vertexShader: WALL_VERTEX,
        fragmentShader: WALL_FRAGMENT,
        side: DoubleSide,
      }),
    );
    reflection.position.set(WALL_WIDTH / 2, -WALL_HEIGHT / 2, 0);
    reflection.scale.y = -1;

    const floorDepth = 400;
    const floor = new Mesh(
      new PlaneGeometry(WALL_WIDTH + 800, floorDepth),
      new ShaderMaterial({
        uniforms: this.shared,
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(WALL_WIDTH / 2, 0, floorDepth / 2);
    floor.renderOrder = 1;

    this.embersUniforms = {
      ...this.shared,
      uPixelRatio: { value: 1 },
      uCentre: { value: new Vector3() },
      uBox: { value: new Vector3(90, 70, 46) },
    };

    const embers = new Points(
      createEmbersGeometry(),
      new ShaderMaterial({
        uniforms: this.embersUniforms,
        vertexShader: EMBERS_VERTEX,
        fragmentShader: EMBERS_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    embers.frustumCulled = false;
    embers.renderOrder = 3;

    const labels = new Group();
    labels.renderOrder = 2;

    for (const region of heap.regions) {
      const isTemplate = region.kind === 'template';
      const words = region.end - region.start;
      const { texture, aspect } = createLabel(
        `${formatAddress(region.start)}  ${region.label.toUpperCase()}  ·  ${words} WORDS`,
      );
      const height = 0.2;
      const mesh = new Mesh(
        new PlaneGeometry(height * aspect, height),
        new MeshBasicMaterial({
          map: texture,
          color: new Color(isTemplate ? COLORS.ember : COLORS.dormant),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );

      // Left-aligned with the first cell of the region, in the empty row above it.
      mesh.position.set(
        (region.start % HEAP_COLUMNS) * CELL_WIDTH +
          (height * aspect) / 2 +
          0.06,
        (Math.floor(region.start / HEAP_COLUMNS) + 1.5) * CELL_HEIGHT,
        0.02,
      );

      labels.add(mesh);
      this.labels.push({ mesh, appearsAt: isTemplate ? region.start : null });
      this.disposables.push(texture, mesh.geometry, mesh.material);
    }

    const backdrop = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.shared,
        vertexShader: BACKDROP_VERTEX,
        fragmentShader: BACKDROP_FRAGMENT,
        depthWrite: false,
        depthTest: false,
      }),
    );
    backdrop.frustumCulled = false;
    backdrop.renderOrder = -1;

    scene.add(backdrop, reflection, wall, floor, labels, embers);

    this.disposables.push(
      words,
      glyphs,
      wallGeometry,
      wall.material,
      reflection.material,
      floor.geometry,
      floor.material,
      embers.geometry,
      embers.material,
      backdrop.geometry,
      backdrop.material,
    );
  }

  /** Applies one frame of a director's choreography. */
  update(
    frame: StageFrame,
    options: { time: number; pixelRatio: number },
  ): void {
    const { shot } = frame;

    this.uniform(this.shared, 'uWriteHead').value = frame.writeHead;
    this.uniform(this.shared, 'uTime').value = options.time;
    this.uniform(this.wallUniforms, 'uProgramCounter').value =
      frame.programCounter ?? -1;
    this.uniform(this.wallUniforms, 'uMarker').value = frame.marker;
    this.uniform(this.wallUniforms, 'uEmptyCells').value = frame.emptyCells;
    this.uniform(this.wallUniforms, 'uProgramCounterSize').value =
      getInstructionSize(this.heap.words[frame.programCounter ?? 0] ?? 0);
    this.uniform(this.embersUniforms, 'uPixelRatio').value = options.pixelRatio;

    // The sparks stay in a box around the point the camera is looking towards.
    (this.uniform(this.embersUniforms, 'uCentre').value as Vector3).set(
      (shot.position[0] + shot.target[0]) / 2,
      Math.max(shot.target[1], shot.position[1] * 0.5) + 6,
      Math.max(shot.position[2] * 0.5, 6),
    );

    for (const label of this.labels) {
      const written =
        label.appearsAt === null
          ? 1
          : Math.min(1, Math.max(0, frame.writeHead - label.appearsAt));

      label.mesh.material.opacity = frame.labels * written;
    }
  }

  dispose(): void {
    for (const disposable of this.disposables) disposable.dispose();
  }

  private uniform(uniforms: Record<string, IUniform>, name: string): IUniform {
    const uniform = uniforms[name];
    if (!uniform) throw new Error(`The stage has no uniform called "${name}".`);
    return uniform;
  }
}

function createEmbersGeometry(): BufferGeometry {
  const seeds = new Float32Array(EMBER_COUNT * 4);

  for (let index = 0; index < seeds.length; index++) {
    seeds[index] = Math.random();
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  // Three.js needs a position attribute to know how many points to draw.
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(EMBER_COUNT * 3), 3),
  );

  return geometry;
}
