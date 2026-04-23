import type { DialogueScript } from '../dialogue/DialogueScript';
import type { Facing } from '../render/SpriteAnimation';

/**
 * 맵 이벤트/컷신을 위한 판별 가능 union DSL.
 * 각 명령은 `type` 필드로 구분되며 EventInterpreter가 실행한다.
 *
 * 흐름 제어:
 *   - if: then/else 브랜치를 중첩 실행 (프레임 스택)
 *   - wait: N ms 대기 (비동기)
 *   - showDialogue / showText: DialogueScene을 위에 올리고 종료 대기
 *   - fadeOut / fadeIn: 스크린 알파 tween
 *   - startBattle / transfer: 현재 scene을 교체/push (Phase 5/8에서 구현, 지금은 stub)
 */
export type EventCommand =
  // --- 텍스트/대화 ---
  | { type: 'showText'; speaker?: string; text: string }
  | { type: 'showDialogue'; script: DialogueScript }
  // --- 시간/흐름 ---
  | { type: 'wait'; ms: number }
  | { type: 'if'; cond: Condition; then: EventCommand[]; else?: EventCommand[] }
  // --- 상태 ---
  | { type: 'setFlag'; key: string; value?: boolean }
  | { type: 'setVar'; key: string; value: number }
  | { type: 'addVar'; key: string; delta: number }
  // --- 씬/카메라 ---
  | { type: 'fadeOut'; ms: number; color?: number }
  | { type: 'fadeIn'; ms: number }
  | { type: 'setFacing'; actor: string; facing: Facing }
  // --- 오디오 (Phase 7 stub) ---
  | { type: 'playSfx'; id: string }
  | { type: 'playBgm'; id: string; fadeMs?: number }
  // --- 다른 씬으로 전이 (stub) ---
  | { type: 'startBattle'; troopId: string; canEscape?: boolean }
  | {
      type: 'transfer';
      mapId: string;
      x: number;
      y: number;
      facing?: Facing;
      fade?: boolean;
    };

export type Condition =
  | { type: 'flag'; key: string; equals?: boolean }
  | { type: 'varEq'; key: string; value: number }
  | { type: 'varGte'; key: string; value: number }
  | { type: 'varLte'; key: string; value: number }
  | { type: 'not'; of: Condition }
  | { type: 'and'; of: Condition[] }
  | { type: 'or'; of: Condition[] };

export type EventScript = readonly EventCommand[];
