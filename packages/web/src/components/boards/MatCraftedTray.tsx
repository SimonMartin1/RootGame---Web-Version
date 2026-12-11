import React from 'react';
import { getCardDef, type FactionId, type PlayerView } from '@root/engine';
import { cardNameEs, ITEM_ES, SUIT_ES } from '../../ui/i18n.js';
import { ItemIconSvg, SuitBadgeSvg } from '../../ui/icons.js';
import { rectFromEl, type MatCardPreview } from './matTypes.js';

interface MatCraftedTrayProps {
  view: PlayerView;
  faction: FactionId;
  onHoverCard: (preview: MatCardPreview | null) => void;
}

export const MatCraftedTray: React.FC<MatCraftedTrayProps> = ({
  view,
  faction,
  onHoverCard,
}) => {
  const player = Object.values(view.players).find((p) => p.faction === faction);
  const craftedItems = player?.craftedItems ?? [];
  const craftedCards = player?.craftedCards ?? [];
  const slotCount = Math.max(4, craftedItems.length);

  return (
    <div className="mat-crafted-tray">
      <div className="mct-title-row">
        <span className="mct-line" />
        <span className="mct-title">Objetos Fabricados</span>
        <span className="mct-line" />
      </div>

      <div className="mct-body">
        <div className="mct-item-slots">
          {Array.from({ length: slotCount }).map((_, idx) => {
            const itemId = craftedItems[idx];
            const itemType = itemId ? view.zones.items[itemId]?.type : undefined;
            return (
              <div
                key={itemId ?? `empty-${idx}`}
                className={`mct-slot ${itemType ? 'is-filled' : 'is-empty'}`}
                title={itemType ? `Objeto fabricado: ${ITEM_ES[itemType]}` : 'Espacio libre para objeto'}
              >
                {itemType && <ItemIconSvg type={itemType} size={22} />}
              </div>
            );
          })}
        </div>

        {craftedCards.length > 0 && (
          <div className="mct-persistent-chips">
            {craftedCards.map((cId) => {
              const suit = getCardDef(cId).suit;
              return (
                <div
                  key={cId}
                  className="mct-card-chip"
                  style={{ borderColor: SUIT_ES[suit].color, background: SUIT_ES[suit].bg }}
                  onMouseEnter={(e) =>
                    onHoverCard({ kind: 'DECK', cardId: cId, rect: rectFromEl(e.currentTarget) })
                  }
                  onMouseLeave={() => onHoverCard(null)}
                  title={`${cardNameEs(cId)} — Efecto persistente (pasá el mouse para leer)`}
                >
                  <SuitBadgeSvg suit={suit} size={12} />
                  <span>{cardNameEs(cId)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
