import type { ClearingId, ClearingSuit, ForestId } from '../types/ids.js';

export interface ClearingDefinition {
  id: ClearingId;
  name: string;
  suit: ClearingSuit;
  slots: number;
  hasRuinSlot: boolean;
  isCorner: boolean;
  oppositeCornerId?: ClearingId;
  paths: readonly ClearingId[];
  rivers: readonly ClearingId[];
  coords: { x: number; y: number };
}

export interface ForestDefinition {
  id: ForestId;
  name: string;
  adjacentClearings: readonly ClearingId[];
  adjacentForests: readonly ForestId[];
  coords: { x: number; y: number };
}

export interface MapDefinition {
  id: 'AUTUMN';
  clearings: Record<ClearingId, ClearingDefinition>;
  forests: Record<ForestId, ForestDefinition>;
}

export const AUTUMN_MAP: MapDefinition = {
  id: 'AUTUMN',
  clearings: {
    C1: {
      id: 'C1',
      name: 'Clearing 1 (NW Corner)',
      suit: 'FOX',
      slots: 1,
      hasRuinSlot: false,
      isCorner: true,
      oppositeCornerId: 'C3',
      paths: ['C5', 'C9', 'C10'],
      rivers: [],
      coords: { x: 110, y: 110 },
    },
    C2: {
      id: 'C2',
      name: 'Clearing 2 (NE Corner)',
      suit: 'MOUSE',
      slots: 2,
      hasRuinSlot: false,
      isCorner: true,
      oppositeCornerId: 'C4',
      paths: ['C5', 'C6', 'C10'],
      rivers: [],
      coords: { x: 890, y: 110 },
    },
    C3: {
      id: 'C3',
      name: 'Clearing 3 (SE Corner)',
      suit: 'RABBIT',
      slots: 1,
      hasRuinSlot: false,
      isCorner: true,
      oppositeCornerId: 'C1',
      paths: ['C6', 'C7', 'C11'],
      rivers: [],
      coords: { x: 890, y: 640 },
    },
    C4: {
      id: 'C4',
      name: 'Clearing 4 (SW Corner)',
      suit: 'RABBIT',
      slots: 1,
      hasRuinSlot: false,
      isCorner: true,
      oppositeCornerId: 'C2',
      paths: ['C8', 'C9', 'C12'],
      rivers: ['C7'],
      coords: { x: 110, y: 640 },
    },
    C5: {
      id: 'C5',
      name: 'Clearing 5 (North)',
      suit: 'RABBIT',
      slots: 2,
      hasRuinSlot: false,
      isCorner: false,
      paths: ['C1', 'C2'],
      rivers: ['C10'],
      coords: { x: 500, y: 95 },
    },
    C6: {
      id: 'C6',
      name: 'Clearing 6 (East)',
      suit: 'FOX',
      slots: 2,
      hasRuinSlot: true,
      isCorner: false,
      paths: ['C2', 'C3', 'C11'],
      rivers: [],
      coords: { x: 870, y: 375 },
    },
    C7: {
      id: 'C7',
      name: 'Clearing 7 (South-East)',
      suit: 'MOUSE',
      slots: 2,
      hasRuinSlot: false,
      isCorner: false,
      paths: ['C3', 'C8', 'C11'],
      rivers: ['C4', 'C11'],
      coords: { x: 640, y: 645 },
    },
    C8: {
      id: 'C8',
      name: 'Clearing 8 (South-West)',
      suit: 'FOX',
      slots: 2,
      hasRuinSlot: false,
      isCorner: false,
      paths: ['C4', 'C7'],
      rivers: [],
      coords: { x: 360, y: 645 },
    },
    C9: {
      id: 'C9',
      name: 'Clearing 9 (West)',
      suit: 'MOUSE',
      slots: 2,
      hasRuinSlot: false,
      isCorner: false,
      paths: ['C1', 'C4', 'C12'],
      rivers: [],
      coords: { x: 130, y: 375 },
    },
    C10: {
      id: 'C10',
      name: 'Clearing 10 (Center-NW)',
      suit: 'RABBIT',
      slots: 2,
      hasRuinSlot: true,
      isCorner: false,
      paths: ['C1', 'C2', 'C12'],
      rivers: ['C5', 'C11'],
      coords: { x: 430, y: 270 },
    },
    C11: {
      id: 'C11',
      name: 'Clearing 11 (Center-East)',
      suit: 'MOUSE',
      slots: 3,
      hasRuinSlot: true,
      isCorner: false,
      paths: ['C3', 'C6', 'C7', 'C12'],
      rivers: ['C7', 'C10'],
      coords: { x: 640, y: 405 },
    },
    C12: {
      id: 'C12',
      name: 'Clearing 12 (Center-SW)',
      suit: 'FOX',
      slots: 2,
      hasRuinSlot: true,
      isCorner: false,
      paths: ['C4', 'C9', 'C10', 'C11'],
      rivers: [],
      coords: { x: 370, y: 450 },
    },
  },
  forests: {
    F1: {
      id: 'F1',
      name: 'North Forest',
      adjacentClearings: ['C1', 'C5', 'C2', 'C10'],
      adjacentForests: ['F2', 'F7'],
      coords: { x: 470, y: 185 },
    },
    F2: {
      id: 'F2',
      name: 'North-West Forest',
      adjacentClearings: ['C1', 'C10', 'C12', 'C9'],
      adjacentForests: ['F1', 'F3', 'F7'],
      coords: { x: 255, y: 290 },
    },
    F3: {
      id: 'F3',
      name: 'South-West Forest',
      adjacentClearings: ['C9', 'C12', 'C4'],
      adjacentForests: ['F2', 'F4'],
      coords: { x: 210, y: 500 },
    },
    F4: {
      id: 'F4',
      name: 'South Forest',
      adjacentClearings: ['C4', 'C12', 'C11', 'C7', 'C8'],
      adjacentForests: ['F3', 'F5', 'F7'],
      coords: { x: 470, y: 555 },
    },
    F5: {
      id: 'F5',
      name: 'South-East Forest',
      adjacentClearings: ['C7', 'C11', 'C3'],
      adjacentForests: ['F4', 'F6'],
      coords: { x: 745, y: 545 },
    },
    F6: {
      id: 'F6',
      name: 'East Forest',
      adjacentClearings: ['C6', 'C3', 'C11'],
      adjacentForests: ['F5', 'F7'],
      coords: { x: 775, y: 465 },
    },
    F7: {
      id: 'F7',
      name: 'Center-East Forest',
      adjacentClearings: ['C2', 'C6', 'C11', 'C12', 'C10'],
      adjacentForests: ['F1', 'F2', 'F4', 'F6'],
      coords: { x: 640, y: 265 },
    },
  },
};

export const ALL_CLEARING_IDS: readonly ClearingId[] = [
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
  'C7',
  'C8',
  'C9',
  'C10',
  'C11',
  'C12',
];

export const ALL_FOREST_IDS: readonly ForestId[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7'];

export function isClearingId(loc: string): loc is ClearingId {
  return loc.startsWith('C');
}

export function isForestId(loc: string): loc is ForestId {
  return loc.startsWith('F');
}

export function areClearingsConnectedByPath(a: ClearingId, b: ClearingId): boolean {
  return AUTUMN_MAP.clearings[a].paths.includes(b);
}

export function areLocationsAdjacentForVagabond(from: string, to: string): boolean {
  if (from === to) return false;
  if (isClearingId(from) && isClearingId(to)) {
    return AUTUMN_MAP.clearings[from].paths.includes(to);
  }
  if (isClearingId(from) && isForestId(to)) {
    return AUTUMN_MAP.forests[to].adjacentClearings.includes(from);
  }
  if (isForestId(from) && isClearingId(to)) {
    return AUTUMN_MAP.forests[from].adjacentClearings.includes(to);
  }
  if (isForestId(from) && isForestId(to)) {
    return AUTUMN_MAP.forests[from].adjacentForests.includes(to);
  }
  return false;
}
