import type { BuildingType, FactionId, ItemType, Suit } from '@root/engine';

import meepleMarquise from './sprites/meeple_marquise.png';
import meepleMarquiseDuo from './sprites/meeple_marquise_duo.png';
import meepleMarquiseTrio from './sprites/meeple_marquise_trio.png';
import meepleMarquiseSquad from './sprites/meeple_marquise_squad.png';
import meepleEyrie from './sprites/meeple_eyrie.png';
import meepleEyrieDuo from './sprites/meeple_eyrie_duo.png';
import meepleEyrieTrio from './sprites/meeple_eyrie_trio.png';
import meepleEyrieSquad from './sprites/meeple_eyrie_squad.png';
import meepleAlliance from './sprites/meeple_alliance.png';
import meepleAllianceDuo from './sprites/meeple_alliance_duo.png';
import meepleAllianceTrio from './sprites/meeple_alliance_trio.png';
import meepleAllianceSquad from './sprites/meeple_alliance_squad.png';
import meepleVagabond from './sprites/meeple_vagabond.png';

import crestMarquise from './sprites/crest_marquise.png';
import crestEyrie from './sprites/crest_eyrie.png';
import crestAlliance from './sprites/crest_alliance.png';
import crestVagabond from './sprites/crest_vagabond.png';

import medallionFox from './sprites/medallion_fox.png';
import medallionRabbit from './sprites/medallion_rabbit.png';
import medallionMouse from './sprites/medallion_mouse.png';
import medallionBird from './sprites/medallion_bird.png';

import buildingSawmill from './sprites/building_sawmill.png';
import buildingWorkshop from './sprites/building_workshop.png';
import buildingRecruiter from './sprites/building_recruiter.png';
import buildingRoost from './sprites/building_roost.png';
import buildingAllianceBase from './sprites/building_alliance_base.png';

import itemBoot from './sprites/item_boot.png';
import itemBag from './sprites/item_bag.png';
import itemCrossbow from './sprites/item_crossbow.png';
import itemHammer from './sprites/item_hammer.png';
import itemSword from './sprites/item_sword.png';
import itemTea from './sprites/item_tea.png';
import itemCoin from './sprites/item_coin.png';

import tokenKeep from './sprites/token_keep.png';
import tokenWood from './sprites/token_wood.png';
import tokenSympathy from './sprites/token_sympathy.png';
import tokenRuin from './sprites/token_ruin.png';
import tokenBattleDie from './sprites/token_battle_die.png';

import slotEmpty from './sprites/slot_empty.png';
import slotRuin from './sprites/slot_ruin.png';
import slotBuilt from './sprites/slot_built.png';

import statusCrown from './sprites/status_crown.png';
import statusBattle from './sprites/status_battle.png';
import statusStart from './sprites/status_start.png';

import miniDecree from './sprites/mini_decree.png';
import miniLantern from './sprites/mini_lantern.png';

export const MEEPLE_SPRITE: Record<FactionId, string> = {
  MARQUISE: meepleMarquise,
  EYRIE: meepleEyrie,
  ALLIANCE: meepleAlliance,
  VAGABOND: meepleVagabond,
};

export const MEEPLE_MULTI_SPRITE: Record<
  Exclude<FactionId, 'VAGABOND'>,
  { duo: string; trio: string; squad: string }
> = {
  MARQUISE: {
    duo: meepleMarquiseDuo,
    trio: meepleMarquiseTrio,
    squad: meepleMarquiseSquad,
  },
  EYRIE: {
    duo: meepleEyrieDuo,
    trio: meepleEyrieTrio,
    squad: meepleEyrieSquad,
  },
  ALLIANCE: {
    duo: meepleAllianceDuo,
    trio: meepleAllianceTrio,
    squad: meepleAllianceSquad,
  },
};

export function getMeepleSprite(faction: FactionId, count = 1): string {
  if (faction === 'VAGABOND' || count <= 1) {
    return MEEPLE_SPRITE[faction];
  }
  const multi = MEEPLE_MULTI_SPRITE[faction];
  if (count === 2) return multi.duo;
  if (count === 3) return multi.trio;
  return multi.squad;
}

export const CREST_SPRITE: Record<FactionId, string> = {
  MARQUISE: crestMarquise,
  EYRIE: crestEyrie,
  ALLIANCE: crestAlliance,
  VAGABOND: crestVagabond,
};

export const SUIT_MEDALLION_SPRITE: Record<Suit, string> = {
  FOX: medallionFox,
  RABBIT: medallionRabbit,
  MOUSE: medallionMouse,
  BIRD: medallionBird,
};

export const BUILDING_SPRITE: Record<BuildingType, string> = {
  MARQUISE_SAWMILL: buildingSawmill,
  MARQUISE_WORKSHOP: buildingWorkshop,
  MARQUISE_RECRUITER: buildingRecruiter,
  EYRIE_ROOST: buildingRoost,
  ALLIANCE_BASE_FOX: buildingAllianceBase,
  ALLIANCE_BASE_RABBIT: buildingAllianceBase,
  ALLIANCE_BASE_MOUSE: buildingAllianceBase,
};

export const ITEM_SPRITE: Partial<Record<ItemType, string>> = {
  BOOT: itemBoot,
  BAG: itemBag,
  CROSSBOW: itemCrossbow,
  HAMMER: itemHammer,
  SWORD: itemSword,
  TEA: itemTea,
  COIN: itemCoin,
};

export const TOKEN_SPRITES = {
  keep: tokenKeep,
  wood: tokenWood,
  sympathy: tokenSympathy,
  ruin: tokenRuin,
  battleDie: tokenBattleDie,
  slotEmpty,
  slotRuin,
  slotBuilt,
  crown: statusCrown,
  battle: statusBattle,
  start: statusStart,
  decree: miniDecree,
  lantern: miniLantern,
} as const;
