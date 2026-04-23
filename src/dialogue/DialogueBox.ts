import type { Renderer } from '../render/Renderer';
import { drawLabelWindow, drawWindow } from '../ui/Window';
import type { DialogueRunner } from './DialogueRunner';

const DIALOGUE_FONT = 'Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
const DIALOGUE_FONT_SIZE = 22;
const CHOICE_FONT_SIZE = 20;
const SPEAKER_FONT_SIZE = 20;

const PADDING = 20;
const BOX_HEIGHT = 180;
const BOTTOM_MARGIN = 30;

/**
 * 화면 하단에 대화창을 렌더한다. runner의 phase에 따라 텍스트/커서/선택지를 표시.
 */
export function renderDialogueBox(
  renderer: Renderer,
  runner: DialogueRunner,
  viewW: number,
  viewH: number,
  tMs: number,
): void {
  const page = runner.currentPage();
  if (!page) return;

  const boxX = 40;
  const boxY = viewH - BOX_HEIGHT - BOTTOM_MARGIN;
  const boxW = viewW - 80;
  const boxH = BOX_HEIGHT;

  drawWindow(renderer, boxX, boxY, boxW, boxH);

  // Speaker label (페이지에 speaker 필드가 있을 때만)
  if (page.speaker) {
    const labelPad = 14;
    const labelW = Math.max(120, page.speaker.length * (SPEAKER_FONT_SIZE * 0.8) + labelPad * 2);
    const labelH = SPEAKER_FONT_SIZE + 16;
    const labelX = boxX + 20;
    const labelY = boxY - labelH / 2;
    drawLabelWindow(renderer, labelX, labelY, labelW, labelH);
    renderer.drawText(page.speaker, labelX + labelPad, labelY + 8, {
      color: 0xffe38a,
      size: SPEAKER_FONT_SIZE,
      fontFamily: DIALOGUE_FONT,
      fontWeight: '600',
    });
  }

  // 본문 텍스트 (typing/waiting/choosing 동일 — 선택지 페이지일 때도 질문 문구가 위에 뜸)
  const visible = runner.visibleText();
  renderer.drawText(visible, boxX + PADDING, boxY + PADDING, {
    color: 0xf7f7f0,
    size: DIALOGUE_FONT_SIZE,
    fontFamily: DIALOGUE_FONT,
    wordWrapWidth: boxW - PADDING * 2,
    lineHeight: DIALOGUE_FONT_SIZE * 1.45,
  });

  // 선택지 목록
  if (runner.isChoosing() && page.choices) {
    const choicesX = boxX + PADDING + 20;
    const choicesY = boxY + PADDING + 60; // 본문 아래
    const choiceSpacing = CHOICE_FONT_SIZE + 10;
    const cursor = runner.choiceIndex();
    page.choices.forEach((c, i) => {
      const y = choicesY + i * choiceSpacing;
      const selected = i === cursor;
      if (selected) {
        // 커서 ▶
        renderer.drawText('▶', choicesX - 24, y, {
          color: 0xffe38a,
          size: CHOICE_FONT_SIZE,
          fontFamily: DIALOGUE_FONT,
        });
      }
      renderer.drawText(c.label, choicesX, y, {
        color: selected ? 0xffe38a : 0xc0c8d4,
        size: CHOICE_FONT_SIZE,
        fontFamily: DIALOGUE_FONT,
        fontWeight: selected ? '600' : 'normal',
      });
    });
  }

  // 진행 표시(▽)  — waiting 상태일 때 깜빡
  if (runner.isWaiting()) {
    const blink = Math.floor(tMs / 400) % 2 === 0;
    if (blink) {
      const bob = Math.sin(tMs / 150) * 2;
      renderer.drawText('▽', boxX + boxW - 32, boxY + boxH - 36 + bob, {
        color: 0xffe38a,
        size: 22,
        fontFamily: DIALOGUE_FONT,
      });
    }
  }
}
