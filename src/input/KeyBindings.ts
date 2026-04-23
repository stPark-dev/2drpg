export type ActionName =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'cancel'
  | 'menu';

/**
 * KeyboardEvent.code 기준 기본 바인딩.
 * 게임 내 설정 메뉴에서 사용자가 재매핑할 수 있도록 구조화.
 */
export const defaultBindings: Record<ActionName, string[]> = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['KeyZ', 'Space', 'Enter'],
  cancel: ['KeyX', 'Escape'],
  menu: ['KeyC', 'Tab'],
};
