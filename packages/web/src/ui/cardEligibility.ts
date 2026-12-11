import type { CardId, PlayerView } from '@root/engine';

export interface HandCardEligibility {
  isCardDecision: boolean;
  eligibleIds: Set<CardId>;
  directOptionByCardId: Map<CardId, string>;
}

const EMPTY_ELIGIBILITY: HandCardEligibility = {
  isCardDecision: false,
  eligibleIds: new Set(),
  directOptionByCardId: new Map(),
};

/**
 * Determines which cards in the viewer's hand are legally selectable
 * during any active card-choosing decision (CHOOSE_CARDS or CARD:/CRAFT: options).
 */
export function computeHandCardEligibility(view: PlayerView | null): HandCardEligibility {
  if (!view || !view.pendingDecision) {
    return EMPTY_ELIGIBILITY;
  }
  const pd = view.pendingDecision;
  if (view.viewerId !== pd.playerId) {
    return EMPTY_ELIGIBILITY;
  }

  if (pd.kind === 'CHOOSE_CARDS') {
    return {
      isCardDecision: true,
      eligibleIds: new Set(pd.pool),
      directOptionByCardId: new Map(),
    };
  }

  if (pd.kind === 'CHOOSE_OPTION') {
    const eligibleIds = new Set<CardId>();
    const directOptionByCardId = new Map<CardId, string>();
    for (const opt of pd.options) {
      if (opt.id.startsWith('CARD:') || opt.id.startsWith('CRAFT:')) {
        const cardId = opt.id.slice(opt.id.indexOf(':') + 1);
        if (cardId) {
          eligibleIds.add(cardId);
          directOptionByCardId.set(cardId, opt.id);
        }
      }
    }
    if (eligibleIds.size > 0) {
      return {
        isCardDecision: true,
        eligibleIds,
        directOptionByCardId,
      };
    }
  }

  return EMPTY_ELIGIBILITY;
}
