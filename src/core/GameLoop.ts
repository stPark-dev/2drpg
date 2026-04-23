import {
  LOGIC_HZ,
  LOGIC_STEP_MS,
  LOGIC_STEP_S,
  MAX_FRAME_MS,
  MAX_UPDATES_PER_FRAME,
} from '../constants';

export interface GameLoopCallbacks {
  update(dt: number): void;
  render(alpha: number): void;
}

export interface GameLoopOptions {
  hz?: number;
  maxFrameMs?: number;
  maxUpdatesPerFrame?: number;
}

export class GameLoop {
  private running = false;
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private readonly stepMs: number;
  private readonly stepSec: number;
  private readonly maxFrameMs: number;
  private readonly maxUpdates: number;
  private readonly cbs: GameLoopCallbacks;

  constructor(cbs: GameLoopCallbacks, opts: GameLoopOptions = {}) {
    const hz = opts.hz ?? LOGIC_HZ;
    this.stepMs = hz === LOGIC_HZ ? LOGIC_STEP_MS : 1000 / hz;
    this.stepSec = hz === LOGIC_HZ ? LOGIC_STEP_S : 1 / hz;
    this.maxFrameMs = opts.maxFrameMs ?? MAX_FRAME_MS;
    this.maxUpdates = opts.maxUpdatesPerFrame ?? MAX_UPDATES_PER_FRAME;
    this.cbs = cbs;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    let delta = now - this.lastTime;
    this.lastTime = now;
    if (delta > this.maxFrameMs) delta = this.maxFrameMs;
    this.accumulator += delta;

    let steps = 0;
    while (this.accumulator >= this.stepMs && steps < this.maxUpdates) {
      this.cbs.update(this.stepSec);
      this.accumulator -= this.stepMs;
      steps++;
    }
    // Spiral-of-death guard: drop leftover accumulator if still overflowing.
    if (steps === this.maxUpdates && this.accumulator >= this.stepMs) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / this.stepMs;
    this.cbs.render(alpha);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
