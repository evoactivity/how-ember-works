/** The debug menu steps the scene by frames of this length. */
export const FRAMES_PER_SECOND = 60;

/**
 * The time that the scene's own motion runs on: the light that travels round
 * the marker, the sparks, and the slow drift of the camera.
 *
 * It is separate from real time so that the debug menu can stop it and move it
 * a frame at a time. The camera still follows the scroll position and the
 * pointer while it is stopped.
 */
export class StageClock {
  /** Seconds since the scene started, not counting the time it was paused. */
  elapsed = 0;
  isPaused = false;

  /** The number of the frame the scene is on. */
  get frame(): number {
    return Math.round(this.elapsed * FRAMES_PER_SECOND);
  }

  /** Called once for each frame that is drawn, with the real time since the last one. */
  tick(seconds: number): void {
    if (!this.isPaused) this.elapsed += seconds;
  }

  /** Moves the scene forwards or backwards by whole frames. It cannot go back past the start. */
  step(frames: number): void {
    this.elapsed = Math.max(0, this.elapsed + frames / FRAMES_PER_SECOND);
  }
}
