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

  for (let x = 0; x < W; x++) {
    data[x] = TREE;
    data[(H - 1) * W + x] = TREE;
  }
  for (let y = 0; y < H; y++) {
    data[y * W] = TREE;
    data[y * W + (W - 1)] = TREE;
  }

  // 좌상단 연못
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 5; dx++) {
      data[(3 + dy) * W + (3 + dx)] = WATER;
    }
  }

  // 가로 돌길 y=12
  for (let x = 2; x < W - 2; x++) {
    data[12 * W + x] = PATH;
  }
  // 세로 돌길 x=16
  for (let y = 6; y < 18; y++) {
    data[y * W + 16] = PATH;
  }

  // 문이 박힌 작은 건물 (플레이어 spawn(8,14) 왼쪽). 문 앞에서 상호작용 테스트.
  // (5,13)/(5,14)/(5,15) = 벽(트리), (6,13) = 벽, (6,15) = 벽, (6,14) = 문
  data[13 * W + 5] = TREE;
  data[14 * W + 5] = TREE;
  data[15 * W + 5] = TREE;
  data[13 * W + 6] = TREE;
  data[15 * W + 6] = TREE;
  data[14 * W + 6] = DOOR;

  // 흩어진 나무
  const scatter: Array<[number, number]> = [
    [10, 6],
    [22, 6],
    [10, 8],
    [22, 8],
    [12, 18],
    [20, 18],
    [25, 3],
    [26, 4],
    [6, 20],
    [7, 20],
  ];
  for (const [x, y] of scatter) data[y * W + x] = TREE;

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

export const sampleMapTileOverrides: TileDefOverrides = {
  [GRASS]: { color: 0x4a7a3a, passable: true, name: 'grass' },
  [PATH]: { color: 0xc2a878, passable: true, name: 'path' },
  [WATER]: { color: 0x4a6fa5, passable: false, name: 'water' },
  [TREE]: { color: 0x2d5a27, passable: false, name: 'tree' },
  [DOOR]: { color: 0x8b4a2b, passable: false, name: 'door' },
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
];
