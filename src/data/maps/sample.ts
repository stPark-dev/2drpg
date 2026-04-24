import type { TiledMapJson, TileDefOverrides } from '../../world/TileMapLoader';
import type { EventScript } from '../../event/EventScript';

const W = 32;
const H = 24;

// gid 규약
const GRASS = 1;
const PATH = 2;
const WATER = 3;
const TREE = 4;
const DOOR = 5;

function buildData(): number[] {
  const data = new Array<number>(W * H).fill(GRASS);
  const set = (x: number, y: number, gid: number): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    data[y * W + x] = gid;
  };

  // 맵 가장자리는 바위 벽 (TREE gid = 어두운 동굴 바위)
  for (let x = 0; x < W; x++) {
    set(x, 0, TREE);
    set(x, H - 1, TREE);
  }
  for (let y = 0; y < H; y++) {
    set(0, y, TREE);
    set(W - 1, y, TREE);
  }

  // 좌상단 호수 (물)
  for (let dy = 0; dy < 4; dy++) {
    for (let dx = 0; dx < 6; dx++) {
      set(3 + dx, 2 + dy, WATER);
    }
  }

  // 가로 돌길 y=12 (사막 통로)
  for (let x = 2; x < W - 2; x++) set(x, 12, PATH);
  // 세로 돌길 x=16
  for (let y = 2; y < H - 2; y++) set(16, y, PATH);

  // 남서쪽 숲 (바위 군집)
  const forestSW: Array<[number, number]> = [
    [3, 18], [4, 18], [5, 18],
    [3, 19], [5, 19],
    [3, 20], [4, 20], [5, 20],
    [7, 19], [7, 20],
    [9, 21],
  ];
  for (const [x, y] of forestSW) set(x, y, TREE);

  // 북동쪽 숲
  const forestNE: Array<[number, number]> = [
    [22, 3], [24, 3], [26, 3], [28, 3],
    [23, 4], [25, 4], [27, 4],
    [22, 5], [24, 5], [26, 5],
    [28, 6], [29, 6],
  ];
  for (const [x, y] of forestNE) set(x, y, TREE);

  // 문이 박힌 작은 건물 (플레이어 spawn(8,14) 왼쪽)
  set(5, 13, TREE);
  set(5, 14, TREE);
  set(5, 15, TREE);
  set(6, 13, TREE);
  set(6, 15, TREE);
  set(6, 14, DOOR);

  // 교차로 주변 모래 광장 (PATH로 확장)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      set(16 + dx, 12 + dy, PATH);
    }
  }

  return data;
}

const TS = 48;

export const sampleMapJson: TiledMapJson = {
  width: W,
  height: H,
  tilewidth: TS,
  tileheight: TS,
  orientation: 'orthogonal',
  infinite: false,
  layers: [
    {
      name: 'ground',
      type: 'tilelayer',
      width: W,
      height: H,
      data: buildData(),
      visible: true,
      opacity: 1,
    },
    {
      name: 'objects',
      type: 'objectgroup',
      objects: [
        {
          id: 1,
          name: 'player_spawn',
          type: 'spawn',
          x: 8 * TS,
          y: 14 * TS,
          width: TS,
          height: TS,
          properties: [{ name: 'facing', value: 'down' }],
        },
        {
          id: 2,
          name: 'npc_woman',
          type: 'npc',
          x: 11 * TS,
          y: 14 * TS,
          width: TS,
          height: TS,
          properties: [
            { name: 'sprite', value: 'woman' },
            { name: 'facing', value: 'down' },
            { name: 'displayName', value: '미아' },
          ],
        },
        {
          id: 3,
          name: 'npc_man',
          type: 'npc',
          x: 14 * TS,
          y: 9 * TS,
          width: TS,
          height: TS,
          properties: [
            { name: 'sprite', value: 'man' },
            { name: 'facing', value: 'down' },
            { name: 'displayName', value: '하루' },
          ],
        },
      ],
    },
  ],
  tilesets: [
    {
      firstgid: 1,
      name: 'terrain',
      tilewidth: TS,
      tileheight: TS,
      tilecount: 5,
      columns: 5,
      tiles: [
        { id: 0, type: 'grass', properties: [{ name: 'passable', value: true }] },
        { id: 1, type: 'path', properties: [{ name: 'passable', value: true }] },
        { id: 2, type: 'water', properties: [{ name: 'passable', value: false }] },
        { id: 3, type: 'tree', properties: [{ name: 'passable', value: false }] },
        { id: 4, type: 'door', properties: [{ name: 'passable', value: false }] },
      ],
    },
  ],
};

// tile.png 는 32×32 타일셋. 우리 맵 TS=48 로 확대 렌더된다.
const TILE_SRC = 32;
const src = (col: number, row: number) => ({
  x: col * TILE_SRC,
  y: row * TILE_SRC,
  w: TILE_SRC,
  h: TILE_SRC,
});

export const TERRAIN_TILESET_ID = 'terrain';
export const TERRAIN_TILESET_URL = '/assets/tilesets/tile.png';

export const sampleMapTileOverrides: TileDefOverrides = {
  [GRASS]: {
    color: 0x4a7a3a,
    passable: true,
    name: 'grass',
    tilesetId: TERRAIN_TILESET_ID,
    src: src(7, 22),
  },
  [PATH]: {
    color: 0xc2a878,
    passable: true,
    name: 'path',
    tilesetId: TERRAIN_TILESET_ID,
    src: src(9, 22),
  },
  [WATER]: {
    color: 0x4a6fa5,
    passable: false,
    name: 'water',
    tilesetId: TERRAIN_TILESET_ID,
    src: src(4, 14),
  },
  [TREE]: {
    color: 0x5a3c22,
    passable: false,
    name: 'tree',
    tilesetId: TERRAIN_TILESET_ID,
    src: src(25, 2),
  },
  [DOOR]: {
    color: 0x7a7a84,
    passable: false,
    name: 'door',
    tilesetId: TERRAIN_TILESET_ID,
    src: src(25, 25),
  },
};

// ---------------------------------------------------------------------------
// 이벤트 스크립트 — NPC onInteract & 트리거 (door / key)
// ---------------------------------------------------------------------------

export const sampleNpcEvents: Record<string, EventScript> = {
  npc_woman: [
    {
      type: 'showDialogue',
      script: {
        pages: [
          { speaker: '미아', text: '어? 처음 보는 얼굴이네. 이 마을에는 무슨 일로 온 거야?', next: 1 },
          {
            speaker: '미아',
            text: '음... 어디서 왔는지는 말해 줄 수 있어?',
            choices: [
              { label: '북쪽 마을에서 왔어.', goto: 2 },
              { label: '사실 기억이 잘 안 나...', goto: 3 },
              { label: '비밀이야.', goto: 4 },
            ],
          },
          {
            speaker: '미아',
            text: '북쪽이라니... 거기는 요즘 슬라임이 많이 나온다던데 무사해서 다행이야.',
            next: 5,
          },
          {
            speaker: '미아',
            text: '기억이 안 난다고? 촌장님한테 가 봐. 이야기를 들어 주실 거야.',
            next: 5,
          },
          { speaker: '미아', text: '흥, 쌀쌀맞기는. 뭐, 사정이 있겠지.', next: 5 },
          { speaker: '미아', text: '어쨌든 잘 부탁해. 마을에 오래 머물 거면 나중에 또 보자.' },
        ],
      },
    },
  ],
  npc_man: [
    {
      type: 'if',
      cond: { type: 'flag', key: 'hasKey' },
      then: [
        {
          type: 'showDialogue',
          script: {
            pages: [
              { speaker: '하루', text: '오, 열쇠를 찾았구나! 저 문 뒤에 뭔가 있다던데...' },
            ],
          },
        },
      ],
      else: [
        {
          type: 'showDialogue',
          script: {
            pages: [
              { speaker: '하루', text: '거기 너! 혹시 모험가야?', next: 1 },
              {
                speaker: '하루',
                text: '숲속에서 열쇠 하나가 반짝이던데. 찾아 보고 와.',
              },
            ],
          },
        },
      ],
    },
  ],
};

export interface TriggerData {
  id: string;
  tileX: number;
  tileY: number;
  onEnter?: EventScript;
  onInteract?: EventScript;
  removeAfterFire?: boolean;
}

export const sampleTriggers: TriggerData[] = [
  {
    id: 'door_west',
    tileX: 6,
    tileY: 14,
    onInteract: [
      {
        type: 'if',
        cond: { type: 'flag', key: 'doorOpen' },
        then: [
          {
            type: 'showText',
            text: '문은 이미 열려 있다. (다음 영역은 아직 공사 중입니다 — Phase 8)',
          },
        ],
        else: [
          {
            type: 'if',
            cond: { type: 'flag', key: 'hasKey' },
            then: [
              { type: 'playSfx', id: 'door_open' },
              { type: 'showText', speaker: '...', text: '철컥. 열쇠가 맞았다!' },
              { type: 'setFlag', key: 'doorOpen' },
              { type: 'fadeOut', ms: 400, color: 0x000000 },
              { type: 'wait', ms: 300 },
              { type: 'showText', text: '문 너머에서 차가운 바람이 스쳤다...' },
              { type: 'fadeIn', ms: 500 },
            ],
            else: [
              {
                type: 'showText',
                text: '문이 굳게 잠겨 있다. 열쇠가 필요하겠어.',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'key_pickup',
    tileX: 14,
    tileY: 20,
    onEnter: [
      {
        type: 'if',
        cond: { type: 'not', of: { type: 'flag', key: 'hasKey' } },
        then: [
          { type: 'playSfx', id: 'item_pickup' },
          { type: 'showText', text: '✦ 풀숲에서 작은 열쇠를 발견했다!' },
          { type: 'setFlag', key: 'hasKey' },
        ],
      },
    ],
    removeAfterFire: true,
  },
  {
    id: 'encounter_slimes',
    tileX: 16,
    tileY: 15,
    onEnter: [
      { type: 'showText', text: '풀숲에서 슬라임이 튀어나왔다!' },
      { type: 'playSfx', id: 'battle_start' },
      { type: 'fadeOut', ms: 350 },
      { type: 'wait', ms: 200 },
      { type: 'startBattle', troopId: 'slime_pair', canEscape: true },
    ],
    removeAfterFire: true,
  },
];
