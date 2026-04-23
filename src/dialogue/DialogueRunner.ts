import type { DialoguePage, DialogueScript } from './DialogueScript';

export type DialoguePhase =
  | 'typing'      // 타이프라이터 진행 중
  | 'waiting'     // 페이지 완전히 출력됨, 사용자 입력 대기
  | 'choosing'    // 선택지 중 하나 선택 대기
  | 'done';       // 대화 종료

/**
 * 대화 재생기. 시간 기반 state machine.
 *
 * 입력 메서드:
 *  - update(dt): 타이프라이터 진행
 *  - advance(): 'typing' → 'waiting' (모든 글자 즉시 표시), 'waiting' → 다음 페이지 or 'done'
 *  - selectChoice(n): 'choosing' 상태에서 n번째 선택지 고름 → 해당 페이지로 이동
 *  - moveChoiceCursor(delta): 'choosing' 상태에서 커서 이동
 *  - cancel(): 대화 강제 종료
 *
 * 출력:
 *  - phase(): 현재 상태
 *  - currentPage(): 현재 페이지 객체
 *  - visibleText(): 현재 보여지는 텍스트 (typing 중에는 prefix)
 *  - choiceIndex(): 현재 선택지 커서 위치
 */
export interface DialogueRunnerOpts {
  /** 초당 글자 수. 기본 50 (20ms/글자). */
  charsPerSecond?: number;
}

export class DialogueRunner {
  private readonly script: DialogueScript;
  private readonly charsPerSec: number;

  private pageIndex: number;
  private phase: DialoguePhase = 'typing';
  private revealedChars = 0;
  private revealAccumMs = 0;
  private choiceCursor = 0;

  constructor(script: DialogueScript, opts: DialogueRunnerOpts = {}) {
    this.script = script;
    this.charsPerSec = opts.charsPerSecond ?? 50;
    this.pageIndex = script.start ?? 0;
    this.prepareCurrentPage();
  }

  getPhase(): DialoguePhase {
    return this.phase;
  }

  currentPage(): DialoguePage | null {
    return this.script.pages[this.pageIndex] ?? null;
  }

  visibleText(): string {
    const p = this.currentPage();
    if (!p) return '';
    return p.text.slice(0, this.revealedChars);
  }

  isTyping(): boolean {
    return this.phase === 'typing';
  }

  isWaiting(): boolean {
    return this.phase === 'waiting';
  }

  isChoosing(): boolean {
    return this.phase === 'choosing';
  }

  isDone(): boolean {
    return this.phase === 'done';
  }

  choiceIndex(): number {
    return this.choiceCursor;
  }

  update(dtSec: number): void {
    if (this.phase !== 'typing') return;
    const page = this.currentPage();
    if (!page) return;
    this.revealAccumMs += dtSec * 1000;
    const charMs = 1000 / this.charsPerSec;
    while (this.revealAccumMs >= charMs && this.revealedChars < page.text.length) {
      this.revealedChars++;
      this.revealAccumMs -= charMs;
    }
    if (this.revealedChars >= page.text.length) {
      this.revealedChars = page.text.length;
      this.revealAccumMs = 0;
      this.onPageRevealed();
    }
  }

  /** confirm 키 처리. typing 중이면 즉시 완성, waiting 중이면 다음 페이지, choosing 중이면 선택 확정. */
  advance(): void {
    const page = this.currentPage();
    if (!page) return;

    if (this.phase === 'typing') {
      this.revealedChars = page.text.length;
      this.onPageRevealed();
      return;
    }
    if (this.phase === 'waiting') {
      // choices 없으면 next 또는 종료
      if (page.next !== undefined) {
        this.gotoPage(page.next);
      } else {
        this.phase = 'done';
      }
      return;
    }
    if (this.phase === 'choosing') {
      const ch = page.choices?.[this.choiceCursor];
      if (ch) this.gotoPage(ch.goto);
    }
  }

  moveChoiceCursor(delta: number): void {
    if (this.phase !== 'choosing') return;
    const page = this.currentPage();
    if (!page || !page.choices) return;
    const n = page.choices.length;
    this.choiceCursor = (this.choiceCursor + delta + n) % n;
  }

  cancel(): void {
    this.phase = 'done';
  }

  private onPageRevealed(): void {
    const page = this.currentPage();
    if (page?.choices && page.choices.length > 0) {
      this.phase = 'choosing';
      this.choiceCursor = 0;
    } else {
      this.phase = 'waiting';
    }
  }

  private gotoPage(idx: number): void {
    if (idx < 0 || idx >= this.script.pages.length) {
      this.phase = 'done';
      return;
    }
    this.pageIndex = idx;
    this.prepareCurrentPage();
  }

  private prepareCurrentPage(): void {
    const page = this.currentPage();
    if (!page) {
      this.phase = 'done';
      return;
    }
    this.revealedChars = 0;
    this.revealAccumMs = 0;
    this.phase = 'typing';
    this.choiceCursor = 0;
    // 빈 텍스트 페이지는 즉시 완성
    if (page.text.length === 0) this.onPageRevealed();
  }
}
