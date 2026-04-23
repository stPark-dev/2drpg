import { GameLoop } from './core/GameLoop';
import { SceneManager } from './core/SceneManager';
import { PixiRenderer } from './render/PixiRenderer';
import { InputManager } from './input/InputManager';
import { FieldScene } from './scenes/FieldScene';
import { gameBus } from './core/EventBus';
import { WorldState } from './event/WorldState';
import { BASE_HEIGHT, BASE_WIDTH } from './constants';

async function main(): Promise<void> {
  const root = document.getElementById('game');
  if (!root) throw new Error('#game 컨테이너를 찾을 수 없습니다');

  const renderer = new PixiRenderer(BASE_WIDTH, BASE_HEIGHT);
  await renderer.mount(root);

  const input = new InputManager();
  input.attach(window);

  const world = new WorldState();
  const scenes = new SceneManager(renderer, input, world);
  await scenes.push(new FieldScene());

  const loop = new GameLoop({
    update: (dt) => {
      scenes.update(dt);
      input.endFrame();
    },
    render: () => {
      scenes.render();
    },
  });
  loop.start();

  gameBus.emit('ready', undefined);
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? `${err.message}\n\n${err.stack ?? ''}` : String(err);
  // eslint-disable-next-line no-console
  console.error('[fatal]', err);
  const pre = document.createElement('pre');
  pre.className = 'fatal';
  pre.textContent = `[fatal]\n${msg}`;
  document.body.appendChild(pre);
});
