/**
 * 대화 스크립트 타입. Phase 3에서는 선택지 분기만 지원 (플래그/변수는 Phase 4 이벤트 시스템).
 *
 * 구조:
 *   DialogueScript = { pages: DialoguePage[], start?: number }
 *   page는 배열 인덱스로 참조. choices는 해당 인덱스로 goto.
 *   next가 없고 choices도 없으면 대화 종료.
 *
 * 예시:
 *   [
 *     { speaker: '소녀', text: '안녕! 처음 보는 얼굴이네.', next: 1 },
 *     { speaker: '소녀', text: '어디서 왔어?',
 *       choices: [
 *         { label: '북쪽 마을에서',     goto: 2 },
 *         { label: '기억이 안 나...',   goto: 3 },
 *       ] },
 *     { speaker: '소녀', text: '북쪽은 요즘 위험하다던데... 무사히 와서 다행이야.' },
 *     { speaker: '소녀', text: '기억 상실이라니, 도움이 필요하면 말해.' },
 *   ]
 */
export interface DialogueChoice {
  label: string;
  goto: number;
}

export interface DialoguePage {
  speaker?: string;
  text: string;
  /** 다음 페이지 인덱스. 생략 시 choices 없으면 대화 종료. */
  next?: number;
  choices?: DialogueChoice[];
}

export interface DialogueScript {
  readonly pages: readonly DialoguePage[];
  /** 시작 페이지 인덱스. 기본 0. */
  readonly start?: number;
}
