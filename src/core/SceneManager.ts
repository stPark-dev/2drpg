import type { Renderer } from '../render/Renderer';
import type { InputState } from '../input/InputManager';
import type { WorldState } from '../event/WorldState';
import { Scene, type SceneContext } from './Scene';

/**
 * Scene 스택 관리자. 동작 규칙:
 *  - update는 topmost scene에만 호출 (하단 scenes freeze).
 *  - render는 스택 bottom-up 순으로 전체 호출 (하단 scene이 배경, 상단이 overlay).
 *  - beginFrame은 bottom scene의 getClearColor를 사용하여 한 번만 호출.
 */
export class SceneManager {
  private readonly stack: Scene[] = [];
  private readonly ctx: SceneContext;

  constructor(renderer: Renderer, input: InputState, world: WorldState) {
    this.ctx = {
      renderer,
      input,
      scenes: this,
      world,
    };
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
    if (this.stack.length === 0) return;
    const bottom = this.stack[0]!;
    const clearColor = bottom.getClearColor();
    this.ctx.renderer.beginFrame(clearColor);
    for (const s of this.stack) s.render(this.ctx);
    this.ctx.renderer.endFrame();
  }
}
