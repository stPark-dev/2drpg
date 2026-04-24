export interface AnimationFrame {
  /** 시트 내 소스 사각형 */
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
  /** 이 프레임이 화면에 보이는 시간(ms) */
  durationMs: number;
}

export interface AnimationClip {
  readonly frames: readonly AnimationFrame[];
  readonly loop: boolean;
}

/**
 * 단일 레이어 애니메이션 재생기. 시간 누적 기반으로 현재 프레임을 계산.
 */
export class SpriteAnimation {
  private clip: AnimationClip;
  private elapsedMs = 0;
  private frameIndex = 0;
  private finished = false;

  constructor(clip: AnimationClip) {
    this.clip = clip;
  }

  setClip(clip: AnimationClip, resetTime = true): void {
    if (this.clip === clip) return;
    this.clip = clip;
    if (resetTime) {
      this.elapsedMs = 0;
      this.frameIndex = 0;
      this.finished = false;
    }
  }

  update(dtSec: number): void {
    if (this.finished) return;
    this.elapsedMs += dtSec * 1000;
    const frames = this.clip.frames;
    while (this.frameIndex < frames.length) {
      const cur = frames[this.frameIndex]!;
      if (this.elapsedMs < cur.durationMs) break;
      this.elapsedMs -= cur.durationMs;
      this.frameIndex++;
    }
    if (this.frameIndex >= frames.length) {
      if (this.clip.loop) {
        this.frameIndex = this.frameIndex % frames.length;
      } else {
        this.frameIndex = frames.length - 1;
        this.finished = true;
      }
    }
  }

  current(): AnimationFrame {
    return this.clip.frames[this.frameIndex]!;
  }

  isFinished(): boolean {
    return this.finished;
  }

  reset(): void {
    this.elapsedMs = 0;
    this.frameIndex = 0;
    this.finished = false;
  }
}

/**
 * 균일 그리드 스프라이트 시트에서 프레임을 잘라내는 헬퍼.
 * col/row는 0-indexed.
 */
export function frame(
  col: number,
  row: number,
  frameW: number,
  frameH: number,
  durationMs: number,
): AnimationFrame {
  return {
    srcX: col * frameW,
    srcY: row * frameH,
    srcW: frameW,
    srcH: frameH,
    durationMs,
  };
}

/**
 * 4방향 캐릭터 시트(3열 × 4행) 표준 매핑.
 * row 0=down, 1=left, 2=right, 3=up. 각 row의 col 0/1/2는 [step-a, idle, step-b].
 */
export type Facing = 'down' | 'left' | 'right' | 'up';

export const DIRECTION_ROW: Record<Facing, number> = {
  down: 0,
  left: 1,
  right: 2,
  up: 3,
};

export interface CharacterAnimationSet {
  idle: Record<Facing, AnimationClip>;
  walk: Record<Facing, AnimationClip>;
}

/**
 * cols×rows 플랫 시트에서 한 방향 순차 프레임을 loop 재생하는 clip을 만든다.
 * 슬라임/몬스터 idle 같은 "한 줄짜리" 애니에 쓰기 편함.
 */
export function buildFlatLoopClip(
  frameW: number,
  frameH: number,
  cols: number,
  rows: number,
  frameDurationMs: number,
  maxFrames?: number,
): AnimationClip {
  const total = cols * rows;
  const limit = maxFrames !== undefined ? Math.min(total, maxFrames) : total;
  const frames: AnimationFrame[] = [];
  for (let i = 0; i < limit; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    frames.push(frame(c, r, frameW, frameH, frameDurationMs));
  }
  return { frames, loop: true };
}

/**
 * 3×4 캐릭터 시트에서 idle/walk × 4방향 애니메이션 세트를 만든다.
 * walk 사이클은 [left-step, idle, right-step, idle] (RPG Maker 관례).
 */
export function buildCharacterAnimations(
  frameW: number,
  frameH: number,
  walkStepMs = 120,
): CharacterAnimationSet {
  const mk = (row: number, cols: number[], ms: number, loop: boolean): AnimationClip => ({
    frames: cols.map((c) => frame(c, row, frameW, frameH, ms)),
    loop,
  });

  const dirs: Facing[] = ['down', 'left', 'right', 'up'];
  const idle = {} as Record<Facing, AnimationClip>;
  const walk = {} as Record<Facing, AnimationClip>;
  for (const d of dirs) {
    const row = DIRECTION_ROW[d];
    idle[d] = mk(row, [1], 1000, true); // 가운데 = 정지 포즈
    walk[d] = mk(row, [0, 1, 2, 1], walkStepMs, true);
  }
  return { idle, walk };
}
