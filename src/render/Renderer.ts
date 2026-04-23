export type DrawLayer = 'world' | 'ui';

/**
 * 로드 옵션. chromaKey가 주어지면 해당 색 근처 픽셀을 투명 처리한다.
 * 알파가 없는 PNG(예: AI 생성 에셋)에서 배경색을 제거할 때 유용.
 */
export interface LoadTextureOpts {
  chromaKey?: {
    /** 투명 처리할 기준 색(RGB, 0..255). */
    r: number;
    g: number;
    b: number;
    /** 각 채널 허용 오차. 기본 16. */
    tolerance?: number;
    /** 이 거리 이상이면 원래 알파 유지, 미만이면 완전 투명. 기본은 tolerance 값. */
    edgeRamp?: number;
  };
}


export interface RectOpts {
  alpha?: number;
  layer?: DrawLayer;
}

export interface TextOpts {
  color?: number;
  size?: number;
  alpha?: number;
  layer?: DrawLayer;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold' | 'lighter' | '500' | '600' | '700';
  wordWrapWidth?: number;
  lineHeight?: number;
  /** 측정된 실제 크기를 반환 받고 싶으면 콜백 (optional) */
}

export interface SpriteOpts {
  /** 소스 서브 프레임 (스프라이트 시트 슬라이싱). 생략 시 전체 텍스처 사용. */
  srcX?: number;
  srcY?: number;
  srcW?: number;
  srcH?: number;
  /** 대상 크기 (px). 생략 시 소스 크기 그대로. */
  destW?: number;
  destH?: number;
  /** 앵커 (0..1). 기본 (0, 0) = 좌상단. (0.5, 0.5) = 중앙. */
  anchorX?: number;
  anchorY?: number;
  tint?: number;
  alpha?: number;
  layer?: DrawLayer;
}

/**
 * 렌더러 추상화. world 레이어는 setCamera의 영향을 받고, ui 레이어는 받지 않는다.
 * 기본 레이어는 drawRect/drawSprite는 'world', drawText는 'ui'.
 */
export interface Renderer {
  readonly width: number;
  readonly height: number;

  mount(parent: HTMLElement): Promise<void>;
  destroy(): void;

  /** URL에서 텍스처를 로드하여 id로 등록한다. 이후 drawSprite(id, ...)로 사용. */
  loadTexture(id: string, url: string, opts?: LoadTextureOpts): Promise<void>;
  hasTexture(id: string): boolean;
  /** 텍스처의 (naturalWidth, naturalHeight). 로드되지 않은 id면 null. */
  getTextureSize(id: string): { w: number; h: number } | null;

  beginFrame(clearColor?: number): void;
  endFrame(): void;

  /** 월드 레이어에 적용되는 카메라 오프셋(px). 기본 (0, 0). */
  setCamera(x: number, y: number): void;

  drawRect(x: number, y: number, w: number, h: number, color: number, opts?: RectOpts): void;
  drawSprite(textureId: string, x: number, y: number, opts?: SpriteOpts): void;
  drawText(text: string, x: number, y: number, opts?: TextOpts): void;
}
