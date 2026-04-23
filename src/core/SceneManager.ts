import type { Scene, SceneContext } from './Scene';

export class SceneManager {
  private readonly stack: Scene[] = [];
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  get current(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  get depth(): number {
    return this.stack.length;
  }

  async push(scene: Scene): Promise<void> {
    this.current?.onPause();
    this.stack.push(scene);
    await scene.onEnter(this.ctx);
  }

  async replace(scene: Scene): Promise<void> {
    const prev = this.stack.pop();
    prev?.onExit();
    this.stack.push(scene);
    await scene.onEnter(this.ctx);
  }

  pop(): void {
    const prev = this.stack.pop();
    prev?.onExit();
    this.current?.onResume();
  }

  update(dt: number): void {
    this.current?.update(dt, this.ctx);
  }

  render(): void {
    this.current?.render(this.ctx);
  }
}
