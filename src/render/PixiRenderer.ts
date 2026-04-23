import {
  Application,
  Assets,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
  Texture,
  type TextStyle,
} from 'pixi.js';
import type {
  Renderer,
  RectOpts,
  SpriteOpts,
  TextOpts,
  DrawLayer,
  LoadTextureOpts,
} from './Renderer';
import { BASE_HEIGHT, BASE_WIDTH, BG_COLOR } from '../constants';

/**
 * PixiJS v8 기반 Renderer 구현.
 * - 내부 캔버스는 base 해상도(예: 320x240)로 렌더하고 CSS 정수배 업스케일.
 * - 외부 GameLoop가 endFrame()에서만 실제 렌더를 트리거하므로 Pixi ticker는 중지.
 * - drawRect/drawSprite/drawText는 각자 풀을 사용하여 재할당 없이 재사용.
 * - 스프라이트 시트 서브 프레임은 (textureId, srcRect) 키로 Texture 캐싱.
 */
export class PixiRenderer implements Renderer {
  readonly width: number;
  readonly height: number;

  private app!: Application;
  private worldLayer!: Container;
  private uiLayer!: Container;

  // 풀 (world + ui 분리)
  private readonly rectPools: Record<DrawLayer, Graphics[]> = { world: [], ui: [] };
  private readonly rectCursors: Record<DrawLayer, number> = { world: 0, ui: 0 };
  private readonly spritePools: Record<DrawLayer, Sprite[]> = { world: [], ui: [] };
  private readonly spriteCursors: Record<DrawLayer, number> = { world: 0, ui: 0 };
  private readonly textPools: Record<DrawLayer, Text[]> = { world: [], ui: [] };
  private readonly textCursors: Record<DrawLayer, number> = { world: 0, ui: 0 };

  private readonly textures = new Map<string, Texture>();
  private readonly subFrames = new Map<string, Texture>();

  private resizeBound = (): void => this.resize();

  constructor(width: number = BASE_WIDTH, height: number = BASE_HEIGHT) {
    this.width = width;
    this.height = height;
  }

  async mount(parent: HTMLElement): Promise<void> {
    this.app = new Application();
    await this.app.init({
      width: this.width,
      height: this.height,
      background: BG_COLOR,
      antialias: true,
      roundPixels: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    this.app.ticker.stop();

    const canvas = this.app.canvas as HTMLCanvasElement;
    parent.appendChild(canvas);

    this.worldLayer = new Container();
    this.worldLayer.label = 'world';
    this.uiLayer = new Container();
    this.uiLayer.label = 'ui';
    this.app.stage.addChild(this.worldLayer);
    this.app.stage.addChild(this.uiLayer);

    this.resize();
    window.addEventListener('resize', this.resizeBound);
  }

  destroy(): void {
    window.removeEventListener('resize', this.resizeBound);
    this.app.destroy(true, { children: true });
    this.textures.clear();
    this.subFrames.clear();
    for (const k of ['world', 'ui'] as const) {
      this.rectPools[k].length = 0;
      this.spritePools[k].length = 0;
      this.textPools[k].length = 0;
    }
  }

  async loadTexture(id: string, url: string, opts: LoadTextureOpts = {}): Promise<void> {
    if (this.textures.has(id)) return;
    let tex: Texture;
    if (opts.chromaKey) {
      tex = await this.loadWithChromaKey(url, opts.chromaKey);
    } else {
      tex = (await Assets.load(url)) as Texture;
    }
    if (tex.source) {
      // HD 비-픽셀아트 에셋이므로 linear. 향후 LoadTextureOpts에 filter 옵션 추가 예정.
      tex.source.scaleMode = 'linear';
    }
    this.textures.set(id, tex);
  }

  /**
   * URL에서 이미지를 로드한 뒤 canvas에 그려 chroma-key 색을 투명 처리하고 Texture로 감싼다.
   * edgeRamp가 주어지면 키 색에 가까울수록 부분 투명 처리(soft edge).
   */
  private async loadWithChromaKey(
    url: string,
    key: NonNullable<LoadTextureOpts['chromaKey']>,
  ): Promise<Texture> {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`이미지 로드 실패: ${url}`));
      img.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2d context 생성 실패');
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = imageData.data;
    const tol = key.tolerance ?? 16;
    const ramp = key.edgeRamp ?? tol;
    const kr = key.r;
    const kg = key.g;
    const kb = key.b;

    for (let i = 0; i < px.length; i += 4) {
      const dr = px[i]! - kr;
      const dg = px[i + 1]! - kg;
      const db = px[i + 2]! - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < tol) {
        px[i + 3] = 0;
      } else if (dist < tol + ramp) {
        const frac = (dist - tol) / ramp;
        px[i + 3] = Math.round(px[i + 3]! * frac);
      }
    }
    ctx.putImageData(imageData, 0, 0);

    const tex = Texture.from(canvas);
    if (tex.source) tex.source.scaleMode = 'linear';
    return tex;
  }

  hasTexture(id: string): boolean {
    return this.textures.has(id);
  }

  getTextureSize(id: string): { w: number; h: number } | null {
    const t = this.textures.get(id);
    if (!t) return null;
    return { w: t.width, h: t.height };
  }

  beginFrame(clearColor?: number): void {
    if (clearColor !== undefined) {
      this.app.renderer.background.color = clearColor;
    }
    for (const layer of ['world', 'ui'] as const) {
      this.rectCursors[layer] = 0;
      this.spriteCursors[layer] = 0;
      this.textCursors[layer] = 0;
      for (const g of this.rectPools[layer]) g.visible = false;
      for (const s of this.spritePools[layer]) s.visible = false;
      for (const t of this.textPools[layer]) t.visible = false;
    }
  }

  setCamera(x: number, y: number): void {
    // 카메라 좌상단을 월드 기준 (x, y)에 둔다 → 월드 레이어를 (-x, -y) 만큼 이동
    this.worldLayer.position.set(Math.round(-x), Math.round(-y));
  }

  drawRect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    opts: RectOpts = {},
  ): void {
    const layer = opts.layer ?? 'world';
    const g = this.acquireRect(layer);
    g.clear();
    g.rect(0, 0, w, h).fill({ color, alpha: opts.alpha ?? 1 });
    g.position.set(x, y);
    g.visible = true;
  }

  drawSprite(textureId: string, x: number, y: number, opts: SpriteOpts = {}): void {
    const tex = this.resolveTexture(textureId, opts);
    if (!tex) return;
    const layer = opts.layer ?? 'world';
    const s = this.acquireSprite(layer);
    s.texture = tex;
    s.anchor.set(opts.anchorX ?? 0, opts.anchorY ?? 0);
    const destW = opts.destW ?? tex.width;
    const destH = opts.destH ?? tex.height;
    s.width = destW;
    s.height = destH;
    s.position.set(x, y);
    s.tint = opts.tint ?? 0xffffff;
    s.alpha = opts.alpha ?? 1;
    s.visible = true;
  }

  drawText(text: string, x: number, y: number, opts: TextOpts = {}): void {
    const layer = opts.layer ?? 'ui';
    const t = this.acquireText(layer);
    t.text = text;
    t.position.set(x, y);
    const style = t.style as TextStyle;
    style.fill = opts.color ?? 0xffffff;
    style.fontSize = opts.size ?? 10;
    style.fontFamily = opts.fontFamily ?? 'ui-monospace, SFMono-Regular, Menlo, monospace';
    style.fontWeight = opts.fontWeight ?? 'normal';
    if (opts.wordWrapWidth) {
      style.wordWrap = true;
      style.wordWrapWidth = opts.wordWrapWidth;
      style.breakWords = true;
    } else {
      style.wordWrap = false;
    }
    if (opts.lineHeight !== undefined) style.lineHeight = opts.lineHeight;
    t.alpha = opts.alpha ?? 1;
    t.visible = true;
  }

  endFrame(): void {
    this.app.renderer.render(this.app.stage);
  }

  private resolveTexture(id: string, opts: SpriteOpts): Texture | null {
    const base = this.textures.get(id);
    if (!base) return null;
    const { srcX, srcY, srcW, srcH } = opts;
    if (srcX === undefined && srcY === undefined && srcW === undefined && srcH === undefined) {
      return base;
    }
    const key = `${id}:${srcX ?? 0}:${srcY ?? 0}:${srcW ?? base.width}:${srcH ?? base.height}`;
    let sub = this.subFrames.get(key);
    if (!sub) {
      sub = new Texture({
        source: base.source,
        frame: new Rectangle(srcX ?? 0, srcY ?? 0, srcW ?? base.width, srcH ?? base.height),
      });
      this.subFrames.set(key, sub);
    }
    return sub;
  }

  private containerFor(layer: DrawLayer): Container {
    return layer === 'world' ? this.worldLayer : this.uiLayer;
  }

  private acquireRect(layer: DrawLayer): Graphics {
    const pool = this.rectPools[layer];
    let g = pool[this.rectCursors[layer]];
    if (!g) {
      g = new Graphics();
      pool.push(g);
      this.containerFor(layer).addChild(g);
    }
    this.rectCursors[layer]++;
    return g;
  }

  private acquireSprite(layer: DrawLayer): Sprite {
    const pool = this.spritePools[layer];
    let s = pool[this.spriteCursors[layer]];
    if (!s) {
      s = new Sprite();
      pool.push(s);
      this.containerFor(layer).addChild(s);
    }
    this.spriteCursors[layer]++;
    return s;
  }

  private acquireText(layer: DrawLayer): Text {
    const pool = this.textPools[layer];
    let t = pool[this.textCursors[layer]];
    if (!t) {
      t = new Text({
        text: '',
        style: {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 10,
          fill: 0xffffff,
        },
      });
      pool.push(t);
      this.containerFor(layer).addChild(t);
    }
    this.textCursors[layer]++;
    return t;
  }

  private resize(): void {
    const canvas = this.app.canvas as HTMLCanvasElement;
    // HD 모드: 비율 유지 + 부드러운 비정수 스케일링 (레터박스 허용)
    const scale = Math.min(window.innerWidth / this.width, window.innerHeight / this.height);
    canvas.style.width = `${this.width * scale}px`;
    canvas.style.height = `${this.height * scale}px`;
  }
}
