import {
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { DIRECTORS, type DirectorName } from './directors/index.ts';
import { damp } from './math.ts';
import { World } from './world/world.ts';
import { MONO_FONT } from './world/textures.ts';

import type { StageClock } from './clock.ts';
import type { Heap } from './heap.ts';

/** What the page tells the stage. The engine reads this once per frame. */
export interface StageInput {
  director: DirectorName;
  /** How far through the current scene the page has scrolled, from 0 to 1. */
  progress: number;
  /** When true the camera does not ease, drift or follow the pointer. */
  reducedMotion: boolean;
}

/** Sharper than this costs a lot of pixels for little visible gain. */
const MAX_PIXEL_RATIO = 1.75;
/** The seconds the scene takes to fade up from black when it first appears. */
const REVEAL_SECONDS = 2.2;

/**
 * Owns the WebGL renderer and draws the world once per frame.
 *
 * Three.js is only imported from this folder, so that it stays out of the
 * script a visitor needs before the page is readable.
 */
export class Engine {
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(42, 1, 0.1, 2400);
  private readonly world: World;
  private readonly resizeObserver: ResizeObserver;

  private readonly position = new Vector3();
  private readonly target = new Vector3();
  private readonly pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };

  private lastFrame = 0;
  private hasPlacedCamera = false;
  private isDisposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: StageInput,
    private readonly heap: Heap,
    private readonly clock: StageClock,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setClearColor(0x000000);

    this.world = new World(this.scene, heap);

    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.85, 0.7, 0.62);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    window.addEventListener('pointermove', this.onPointerMove, {
      passive: true,
    });
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.renderer.setAnimationLoop(this.frame);
  }

  /** Loads the font the wall's digits are drawn with, then starts the engine. */
  static async create(
    canvas: HTMLCanvasElement,
    input: StageInput,
    heap: Heap,
    clock: StageClock,
  ): Promise<Engine> {
    try {
      await document.fonts.load(`500 88px ${MONO_FONT}`, '0123456789ABCDEF');
    } catch {
      // The digits are drawn in the fallback monospace font.
    }

    return new Engine(canvas, input, heap, clock);
  }

  dispose(): void {
    this.isDisposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.world.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private readonly frame = (now: number): void => {
    // After a pause the first frame must not jump the scene forward.
    const delta =
      this.lastFrame === 0 ? 0 : Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    // The scene's own motion runs on the clock, which the debug menu can stop.
    // The camera below eases in real time, so it still follows the scroll position.
    this.clock.tick(delta);

    const { elapsed } = this.clock;

    const { director, progress, reducedMotion } = this.input;
    const frame = DIRECTORS[director](progress, this.heap, {
      aspect: this.camera.aspect,
    });
    const { shot } = frame;
    const snap = reducedMotion || !this.hasPlacedCamera;
    this.hasPlacedCamera = true;

    // The camera eases towards the shot. This also carries it from one scene to the next.
    const ease = (current: number, to: number): number =>
      snap ? to : damp(current, to, 5, delta);

    this.position.set(
      ease(this.position.x, shot.position[0]),
      ease(this.position.y, shot.position[1]),
      ease(this.position.z, shot.position[2]),
    );
    this.target.set(
      ease(this.target.x, shot.target[0]),
      ease(this.target.y, shot.target[1]),
      ease(this.target.z, shot.target[2]),
    );
    this.camera.fov = ease(this.camera.fov, shot.fov);

    this.pointer.easedX = damp(
      this.pointer.easedX,
      reducedMotion ? 0 : this.pointer.x,
      2.5,
      delta,
    );
    this.pointer.easedY = damp(
      this.pointer.easedY,
      reducedMotion ? 0 : this.pointer.y,
      2.5,
      delta,
    );

    // The camera leans a little towards the pointer and never stays perfectly still.
    const reach = this.position.distanceTo(this.target) * 0.035;
    const drift = reducedMotion ? 0 : 1;

    this.camera.position.set(
      this.position.x +
        this.pointer.easedX * reach +
        Math.sin(elapsed * 0.31) * reach * 0.12 * drift,
      this.position.y -
        this.pointer.easedY * reach * 0.6 +
        Math.sin(elapsed * 0.23) * reach * 0.1 * drift,
      this.position.z,
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();

    this.world.update(frame, {
      time: elapsed,
      pixelRatio: this.renderer.getPixelRatio(),
    });

    // The scene fades up from black. The fade is applied to the finished frame,
    // after the bloom pass. Dimming the scene itself would hold everything under
    // the level that blooms, and the glow would switch on late and all at once.
    this.renderer.toneMappingExposure = reducedMotion
      ? 1
      : Math.min(elapsed / REVEAL_SECONDS, 1) ** 2;

    this.composer.render(delta);
  };

  private resize(): void {
    if (this.isDisposed) return;

    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;

    const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  private readonly onVisibilityChange = (): void => {
    this.lastFrame = 0;
    this.renderer.setAnimationLoop(document.hidden ? null : this.frame);
  };
}
