import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { getCardDef, type CardId } from '@root/engine';
import {
  CARD_BACK_URL,
  CARD_HEADER_COLORS,
  getCardArtUrl,
  getCardRuleTextEs,
  getDominanceShortConditionEs,
} from '../ui/cardMeta.js';
import { cardNameEs } from '../ui/i18n.js';
import {
  CrownIconSvg,
  DeckIconSvg,
  ItemIconSvg,
  SuitBadgeSvg,
  SwordIconSvg,
} from '../ui/icons.js';

export interface RootCardProps {
  cardId: CardId;
  variant: 'compact' | 'expanded';
  canCraft?: boolean;
  isDisabled?: boolean;
  isSelected?: boolean;
  isSelectable?: boolean;
  isExtraPool?: boolean;
  layoutId?: string;
  className?: string;
}

export const RootCard: React.FC<RootCardProps> = ({
  cardId,
  variant,
  canCraft = false,
  isDisabled = false,
  isSelected = false,
  isSelectable = false,
  isExtraPool = false,
  layoutId,
  className = '',
}) => {
  const def = getCardDef(cardId);
  const title = cardNameEs(cardId);
  const headerPalette = CARD_HEADER_COLORS[def.suit];
  const artUrl = getCardArtUrl(cardId);
  const isExpanded = variant === 'expanded';

  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [artUrl]);

  const kindClass = `is-kind-${def.kind.toLowerCase()}`;
  const stateClasses = [
    'root-card',
    isExpanded ? 'is-expanded' : 'is-compact',
    kindClass,
    canCraft ? 'is-craftable' : '',
    isSelectable ? 'is-selectable' : '',
    isSelected ? 'is-selected' : '',
    isDisabled ? 'is-disabled' : '',
    isExtraPool ? 'is-extra-pool' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const categoryLabel = (() => {
    if (isExtraPool) return 'Disponible';
    switch (def.kind) {
      case 'ITEM':
        return 'Objeto';
      case 'PERSISTENT':
        return isExpanded ? '∞ Persistente · Efecto continuo' : '∞ Persistente';
      case 'IMMEDIATE':
        return isExpanded ? '⚡ Efecto inmediato · Al fabricar' : '⚡ Al fabricar';
      case 'AMBUSH':
        return '⚔ ¡Emboscada!';
      case 'DOMINANCE':
        return '♛ Dominación';
    }
  })();

  const cardInner = (
    <div className={stateClasses}>
      {/* Cabecera */}
      <div
        className="rc-head"
        style={{
          background: headerPalette.bg,
          color: headerPalette.text,
          borderBottomColor: headerPalette.border,
        }}
      >
        <span className="rc-suit-pill">
          <SuitBadgeSvg suit={def.suit} size={isExpanded ? 20 : 15} />
        </span>
        <span className="rc-title">{title}</span>
      </div>

      {/* Ventana de Ilustración */}
      <div className="rc-art-window">
        {!imgFailed ? (
          <img
            src={artUrl}
            alt={title}
            className="rc-art-img"
            loading="eager"
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="rc-art-fallback">
            <SuitBadgeSvg suit={def.suit} size={isExpanded ? 64 : 38} />
          </div>
        )}
      </div>

      {/* Etiqueta de Categoría */}
      <div className="rc-category-bar">
        <span>{categoryLabel}</span>
      </div>

      {/* Caja de Reglas (solo en modo inspección / T2) */}
      {isExpanded && (
        <div className="rc-rules-box">
          <p>{getCardRuleTextEs(cardId)}</p>
        </div>
      )}

      {/* Pie de Fabricación y Recompensa */}
      <div className={`rc-foot ${canCraft ? 'is-craft-ready' : ''}`}>
        <div className="rc-foot-left">
          {def.craftCost.length > 0 ? (
            <span className={`rc-cost-pips ${canCraft ? 'is-craft-ready' : ''}`}>
              {def.craftCost.map((s, idx) =>
                s === 'ANY' ? (
                  <span
                    key={idx}
                    className="rc-wild-pip"
                    title="Cualquier palo de fabricación"
                  >
                    ?
                  </span>
                ) : (
                  <span key={idx} className="rc-cost-pip-circle">
                    <SuitBadgeSvg suit={s} size={isExpanded ? 16 : 12} />
                  </span>
                ),
              )}
            </span>
          ) : def.kind === 'AMBUSH' ? (
            <span className="rc-combat-pill">
              <SwordIconSvg size={isExpanded ? 14 : 11} />
              <span>Combate</span>
            </span>
          ) : def.kind === 'DOMINANCE' ? (
            <span className="rc-dominance-pill">
              <CrownIconSvg size={isExpanded ? 14 : 11} color="#92400e" />
              <span>{getDominanceShortConditionEs(def.suit)}</span>
            </span>
          ) : (
            <span className="rc-no-cost">Sin costo</span>
          )}
        </div>

        {(def.itemType || def.vp) && (
          <div className="rc-reward-seal">
            {def.itemType && <ItemIconSvg type={def.itemType} size={isExpanded ? 17 : 13} />}
            {def.vp ? <span className="rc-vp-badge">+{def.vp} PV</span> : null}
          </div>
        )}
      </div>
    </div>
  );

  if (layoutId) {
    return (
      <motion.div
        layoutId={layoutId}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        style={{ display: 'inline-flex' }}
      >
        {cardInner}
      </motion.div>
    );
  }

  return cardInner;
};

export const RootCardBack: React.FC<{ variant?: 'compact' | 'expanded'; className?: string }> = ({
  variant = 'expanded',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`root-card root-card-back ${
        variant === 'expanded' ? 'is-expanded' : 'is-compact'
      } ${className}`}
    >
      {!imgFailed ? (
        <img
          src={CARD_BACK_URL}
          alt="Carta oculta de Root"
          className="rc-back-img"
          draggable={false}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="card-back-inner">
          <DeckIconSvg size={32} />
          <strong>ROOT</strong>
          <span>Carta Oculta</span>
        </div>
      )}
    </div>
  );
};
