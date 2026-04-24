import type { MapObject, TileDef, TileGid, TileLayer, TileMap } from './TileMap';

/**
 * Tiled Map Editor JSON (.tmj) 의 최소 부분집합 타입.
 * 필요한 필드만 선언하고 나머지는 무시.
 */
export interface TiledProperty {
  name: string;
  type?: string;
  value: string | number | boolean;
}

interface TiledTileLayer {
  name: string;
  type: 'tilelayer';
  width: number;
  height: number;
  data: number[];
  visible?: boolean;
  opacity?: number;
}

interface TiledObject {
  id: number;
  name?: string;
  type?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  properties?: TiledProperty[];
}

interface TiledObjectGroup {
  name: string;
  type: 'objectgroup';
  objects: TiledObject[];
}

type TiledLayer = TiledTileLayer | TiledObjectGroup;

interface TiledTileDef {
  id: number;
  type?: string;
  properties?: TiledProperty[];
}

interface TiledTileset {
  firstgid: number;
  name?: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image?: string;
  tiles?: TiledTileDef[];
}

export interface TiledMapJson {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  orientation?: string;
  infinite?: boolean;
  layers: TiledLayer[];
  tilesets: TiledTileset[];
  properties?: TiledProperty[];
}

/**
 * 타일 정의 오버라이드. 로더 외부에서 각 gid에 어떤 색/passable을 매핑할지 지정.
 * key = gid, value = TileDef (color, passable).
 * 실제 타일셋 이미지가 없어도 이 오버라이드로 맵이 렌더된다.
 */
export interface TileDefOverrides {
  [gid: number]: Omit<TileDef, 'gid'>;
}

function propsToRecord(
  props?: TiledProperty[],
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  for (const p of props) out[p.name] = p.value;
  return out;
}

export class TileMapLoader {
  static parse(json: TiledMapJson, overrides: TileDefOverrides = {}): TileMap {
    if (json.orientation && json.orientation !== 'orthogonal') {
      throw new Error(`지원하지 않는 맵 방식: ${json.orientation}`);
    }
    if (json.infinite) {
      throw new Error('infinite 맵은 아직 지원하지 않습니다');
    }

    const layers: TileLayer[] = [];
    const objects: MapObject[] = [];

    json.layers.forEach((l, order) => {
      if (l.type === 'tilelayer') {
        layers.push({
          name: l.name,
          width: l.width,
          height: l.height,
          data: l.data.slice(),
          visible: l.visible ?? true,
          opacity: l.opacity ?? 1,
          order,
        });
      } else if (l.type === 'objectgroup') {
        for (const o of l.objects) {
          objects.push({
            id: o.id,
            name: o.name ?? '',
            type: o.type ?? '',
            x: o.x,
            y: o.y,
            width: o.width ?? 0,
            height: o.height ?? 0,
            properties: propsToRecord(o.properties),
          });
        }
      }
    });

    const tiles = new Map<TileGid, TileDef>();
    for (const ts of json.tilesets) {
      for (const tileDef of ts.tiles ?? []) {
        const gid: TileGid = ts.firstgid + tileDef.id;
        const props = propsToRecord(tileDef.properties);
        const override = overrides[gid];
        const color =
          override?.color ?? (typeof props['color'] === 'number' ? (props['color'] as number) : 0xffffff);
        const passable =
          override?.passable ?? (props['passable'] === undefined ? true : Boolean(props['passable']));
        tiles.set(gid, {
          gid,
          color,
          passable,
          name: override?.name ?? (tileDef.type || ts.name),
          src: override?.src,
          tilesetId: override?.tilesetId,
        });
      }
      // tiles 배열에 없는 gid들도 overrides로 채우기
      for (let i = 0; i < ts.tilecount; i++) {
        const gid: TileGid = ts.firstgid + i;
        if (tiles.has(gid)) continue;
        const override = overrides[gid];
        if (override) {
          tiles.set(gid, { gid, ...override });
        }
      }
    }

    // 맵 레벨 'bgm' 프로퍼티
    const mapProps = propsToRecord(json.properties);
    const bgmVal = mapProps['bgm'];
    const bgm = typeof bgmVal === 'string' ? bgmVal : undefined;

    return {
      width: json.width,
      height: json.height,
      tileWidth: json.tilewidth,
      tileHeight: json.tileheight,
      layers,
      objects,
      tiles,
      bgm,
    };
  }
}
