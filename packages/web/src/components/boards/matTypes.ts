import type { CardId, EyrieLeaderId, QuestId, VagabondCharacterId } from '@root/engine';

export interface HoverAnchorRect {
  left: number;
  top: number;
  width: number;
}

export type MatCardPreview =
  | { kind: 'DECK'; cardId: CardId; rect: HoverAnchorRect }
  | { kind: 'VIZIER'; rect: HoverAnchorRect }
  | {
      kind: 'LEADER';
      leaderId: EyrieLeaderId;
      status?: 'ACTIVE' | 'AVAILABLE' | 'USED';
      rect: HoverAnchorRect;
    }
  | { kind: 'CHARACTER'; characterId: VagabondCharacterId; rect: HoverAnchorRect }
  | { kind: 'QUEST'; questId: QuestId; rect: HoverAnchorRect };

export function rectFromEl(el: HTMLElement): HoverAnchorRect {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width };
}
