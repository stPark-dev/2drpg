import type { Renderer, DrawLayer } from '../render/Renderer';

export interface WindowStyle {
  bgColor?: number;
  bgAlpha?: number;
  borderColor?: number;
  borderWidth?: number;
  layer?: DrawLayer;
}

const DEFAULT_STYLE: Required<WindowStyle> = {
  bgColor: 0x0a0f1a,
  bgAlpha: 0.88,
  borderColor: 0xc8d4e8,
  borderWidth: 2,
  layer: 'ui',
};

/**
 * 반투명 배경 + 외곽 테두리 사각 윈도우.
 * Phase 4 이후 9-slice 에셋으로 교체 예정.
 */
export function drawWindow(
  renderer: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  style: WindowStyle = {},
): void {
  const s = { ...DEFAULT_STYLE, ...style };

  renderer.drawRect(x, y, w, h, s.bgColor, { alpha: s.bgAlpha, layer: s.layer });

  const bw = s.borderWidth;
  renderer.drawRect(x, y, w, bw, s.borderColor, { layer: s.layer });
  renderer.drawRect(x, y + h - bw, w, bw, s.borderColor, { layer: s.layer });
  renderer.drawRect(x, y, bw, h, s.borderColor, { layer: s.layer });
  renderer.drawRect(x + w - bw, y, bw, h, s.borderColor, { layer: s.layer });
}

/**
 * 작은 이중-라인 강조 윈도우 (speaker 라벨용).
 */
export function drawLabelWindow(
  renderer: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  style: WindowStyle = {},
): void {
  drawWindow(renderer, x, y, w, h, {
    bgColor: 0x1a2030,
    bgAlpha: 0.95,
    borderColor: 0xffe38a,
    borderWidth: 2,
    ...style,
  });
}
