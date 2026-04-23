import { defaultBindings, type ActionName } from './KeyBindings';

export interface InputState {
  isDown(action: ActionName): boolean;
  wasPressed(action: ActionName): boolean;
  wasReleased(action: ActionName): boolean;
  /** 한글/일본어 IME 조합 중이면 true. 조합 중엔 키 입력이 게임에 도달하지 않을 수 있음. */
  isComposing(): boolean;
  /** 디버그용: 현재 눌려있는 keyboard code 스냅샷. */
  snapshot(): { down: string[]; composing: boolean };
}

/**
 * 키보드 이벤트를 액션으로 정규화한다. Scene은 InputState 인터페이스만 의존.
 * 매 update 사이클 끝에 endFrame()을 호출하여 wasPressed/wasReleased 상태를 비운다.
 */
export class InputManager implements InputState {
  private bindings: Record<ActionName, string[]>;
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly released = new Set<string>();
  private composing = false;
  private detach: (() => void) | null = null;

  constructor(bindings: Record<ActionName, string[]> = defaultBindings) {
    this.bindings = bindings;
  }

  setBindings(bindings: Record<ActionName, string[]>): void {
    this.bindings = bindings;
  }

  attach(target: Window | HTMLElement = window): () => void {
    const onDown = (ev: Event): void => {
      const e = ev as KeyboardEvent;
      if (e.repeat) return;
      // IME 조합 중(keyCode 229) 들어오는 이벤트는 code가 비거나 'Unidentified'일 수 있음 → 무시.
      if (e.isComposing || e.keyCode === 229 || !e.code || e.code === 'Unidentified') {
        this.composing = true;
        return;
      }
      if (this.isBound(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    };
    const onUp = (ev: Event): void => {
      const e = ev as KeyboardEvent;
      if (!e.code || e.code === 'Unidentified') return;
      if (this.down.has(e.code)) this.released.add(e.code);
      this.down.delete(e.code);
    };
    const onBlur = (): void => {
      this.down.clear();
      this.composing = false;
    };
    const onCompositionStart = (): void => {
      this.composing = true;
      // 조합이 시작되면 눌려 있던 키를 놓친 것으로 간주(stuck key 방지).
      this.down.clear();
    };
    const onCompositionEnd = (): void => {
      this.composing = false;
    };

    target.addEventListener('keydown', onDown);
    target.addEventListener('keyup', onUp);
    target.addEventListener('blur', onBlur);
    target.addEventListener('compositionstart', onCompositionStart);
    target.addEventListener('compositionend', onCompositionEnd);

    this.detach = () => {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
      target.removeEventListener('compositionstart', onCompositionStart);
      target.removeEventListener('compositionend', onCompositionEnd);
      this.detach = null;
    };
    return this.detach;
  }

  /**
   * GameLoop의 한 update 사이클 끝에서 호출. 엣지 트리거 상태를 소비 처리.
   */
  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
  }

  isDown(action: ActionName): boolean {
    for (const code of this.bindings[action]) {
      if (this.down.has(code)) return true;
    }
    return false;
  }

  wasPressed(action: ActionName): boolean {
    for (const code of this.bindings[action]) {
      if (this.pressed.has(code)) return true;
    }
    return false;
  }

  wasReleased(action: ActionName): boolean {
    for (const code of this.bindings[action]) {
      if (this.released.has(code)) return true;
    }
    return false;
  }

  isComposing(): boolean {
    return this.composing;
  }

  snapshot(): { down: string[]; composing: boolean } {
    return { down: [...this.down], composing: this.composing };
  }

  private isBound(code: string): boolean {
    for (const action of Object.keys(this.bindings) as ActionName[]) {
      if (this.bindings[action].includes(code)) return true;
    }
    return false;
  }
}
