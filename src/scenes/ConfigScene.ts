import { Scene, type SceneContext } from '../core/Scene';
import { BASE_WIDTH } from '../constants';
import { drawWindow } from '../ui/Window';
import { UI_FONT, UI_COLORS } from '../ui/Ui';
import { getConfig, setConfig, type TextSpeed } from '../config/Config';

type ConfigRowId = 'textSpeed' | 'masterVolume' | 'bgmVolume' | 'sfxVolume';

interface Row {
  id: ConfigRowId;
  label: string;
  kind: 'enum' | 'slider';
  enumValues?: readonly TextSpeed[];
  enumLabels?: Record<TextSpeed, string>;
  sliderStep?: number;
}

const TEXT_SPEED_LABELS: Record<TextSpeed, string> = {
  slow: '느리게',
  normal: '보통',
  fast: '빠르게',
};

const ROWS: readonly Row[] = [
  {
    id: 'textSpeed',
    label: '텍스트 속도',
    kind: 'enum',
    enumValues: ['slow', 'normal', 'fast'],
    enumLabels: TEXT_SPEED_LABELS,
  },
  { id: 'masterVolume', label: '전체 볼륨', kind: 'slider', sliderStep: 0.1 },
  { id: 'bgmVolume', label: 'BGM 볼륨', kind: 'slider', sliderStep: 0.1 },
  { id: 'sfxVolume', label: '효과음 볼륨', kind: 'slider', sliderStep: 0.1 },
];

/**
 * 설정 메뉴. 현재는 텍스트 속도만 실제 효과(DialogueRunner). 볼륨은 Phase 7에 연결 예정.
 * 변경은 즉시 저장(setConfig) — 별도 확정 버튼 없음.
 */
export class ConfigScene extends Scene {
  private cursor = 0;

  isOpaque(): boolean {
    return true;
  }

  getClearColor(): number {
    return 0x0a0f1a;
  }

  onEnter(): void {}
  onExit(): void {}

  update(_dt: number, ctx: SceneContext): void {
    const input = ctx.input;
    if (input.wasPressed('cancel') || input.wasPressed('menu')) {
      void ctx.scenes.pop();
      return;
    }
    if (input.wasPressed('up')) this.cursor = (this.cursor + ROWS.length - 1) % ROWS.length;
    if (input.wasPressed('down')) this.cursor = (this.cursor + 1) % ROWS.length;
    if (input.wasPressed('left')) this.adjust(-1);
    if (input.wasPressed('right')) this.adjust(1);
  }

  private adjust(dir: -1 | 1): void {
    const row = ROWS[this.cursor]!;
    const cfg = getConfig();
    if (row.kind === 'enum') {
      const vals = row.enumValues!;
      const cur = cfg[row.id] as TextSpeed;
      const idx = vals.indexOf(cur);
      const next = vals[(idx + dir + vals.length) % vals.length]!;
      setConfig({ [row.id]: next } as Partial<typeof cfg>);
    } else {
      const step = row.sliderStep ?? 0.1;
      const cur = cfg[row.id] as number;
      const next = Math.min(1, Math.max(0, Math.round((cur + step * dir) * 10) / 10));
      setConfig({ [row.id]: next } as Partial<typeof cfg>);
    }
  }

  render(ctx: SceneContext): void {
    const { renderer } = ctx;
    const cfg = getConfig();

    renderer.drawText('설정', 40, 24, {
      color: UI_COLORS.textAccent,
      size: 28,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    renderer.drawText('↑↓ 이동   ←→ 변경   X/ESC 닫기', BASE_WIDTH - 360, 30, {
      color: UI_COLORS.textDim,
      size: 14,
      fontFamily: UI_FONT,
    });

    const panelX = 60;
    const panelY = 100;
    const panelW = BASE_WIDTH - 120;
    const panelH = 80 + ROWS.length * 60;
    drawWindow(renderer, panelX, panelY, panelW, panelH);

    for (let i = 0; i < ROWS.length; i++) {
      const row = ROWS[i]!;
      const y = panelY + 30 + i * 60;
      const selected = this.cursor === i;
      if (selected) {
        renderer.drawText('▶', panelX + 16, y, {
          color: UI_COLORS.cursor,
          size: 22,
          fontFamily: UI_FONT,
        });
      }
      renderer.drawText(row.label, panelX + 48, y, {
        color: selected ? UI_COLORS.text : UI_COLORS.textDim,
        size: 18,
        fontFamily: UI_FONT,
        fontWeight: selected ? '600' : 'normal',
      });

      // 값 표시
      const valueX = panelX + 320;
      if (row.kind === 'enum') {
        const val = cfg[row.id] as TextSpeed;
        const label = row.enumLabels?.[val] ?? val;
        renderer.drawText(`◀  ${label}  ▶`, valueX, y, {
          color: selected ? UI_COLORS.textAccent : UI_COLORS.textDim,
          size: 18,
          fontFamily: UI_FONT,
          fontWeight: selected ? '600' : 'normal',
        });
      } else {
        const val = cfg[row.id] as number;
        // 슬라이더 바
        const barX = valueX;
        const barY = y + 8;
        const barW = 300;
        const barH = 12;
        renderer.drawRect(barX, barY, barW, barH, UI_COLORS.barBg, { layer: 'ui' });
        renderer.drawRect(barX, barY, Math.round(barW * val), barH, UI_COLORS.bar, {
          layer: 'ui',
        });
        renderer.drawText(`${Math.round(val * 100)}%`, barX + barW + 16, y, {
          color: selected ? UI_COLORS.textAccent : UI_COLORS.textDim,
          size: 16,
          fontFamily: UI_FONT,
        });
      }
    }
  }
}
