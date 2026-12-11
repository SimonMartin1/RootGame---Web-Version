import React, { useEffect, useState } from 'react';
import {
  BASE_QUESTS,
  VAGABOND_CHARACTERS,
  type EyrieLeaderId,
  type QuestId,
  type VagabondCharacterId,
} from '@root/engine';
import {
  EYRIE_LEADER_ART,
  EYRIE_LEADER_CARD_COPY,
  EYRIE_VIZIER_ART,
  EYRIE_VIZIER_COPY,
  getQuestArtUrl,
  VAGABOND_CHAR_ART,
  VAGABOND_CHAR_CARD_COPY,
} from '../ui/factionCards.js';
import { CARD_HEADER_COLORS } from '../ui/cardMeta.js';
import { CHARACTER_ES, LEADER_ES, questNameEs, SUIT_ES } from '../ui/i18n.js';
import { DeckIconSvg, FactionMeepleSvg, ItemIconSvg, SuitBadgeSvg } from '../ui/icons.js';

export type FactionCardProps =
  | {
      kind: 'LEADER';
      leaderId: EyrieLeaderId;
      variant: 'compact' | 'expanded';
      status?: 'ACTIVE' | 'AVAILABLE' | 'USED';
      className?: string;
    }
  | {
      kind: 'VIZIER';
      variant: 'compact' | 'expanded';
      className?: string;
    }
  | {
      kind: 'CHARACTER';
      characterId: VagabondCharacterId;
      variant: 'compact' | 'expanded';
      className?: string;
    }
  | {
      kind: 'QUEST';
      questId: QuestId;
      variant: 'compact' | 'expanded';
      className?: string;
    };

export const FactionCard: React.FC<FactionCardProps> = (props) => {
  const isExpanded = props.variant === 'expanded';
  const [imgFailed, setImgFailed] = useState(false);

  const meta = (() => {
    if (props.kind === 'LEADER') {
      const info = EYRIE_LEADER_CARD_COPY[props.leaderId];
      return {
        artUrl: EYRIE_LEADER_ART[props.leaderId],
        title: LEADER_ES[props.leaderId],
        headBg: '#1e3a8a',
        headText: '#ffffff',
        headBorder: '#172554',
        category:
          props.status === 'ACTIVE'
            ? '★ Líder Activo · Nido'
            : props.status === 'USED'
              ? 'Depuesto · En reserva'
              : 'Líder del Nido',
        rule: info.rule,
        footLeft: info.viziers,
        badge: <FactionMeepleSvg faction="EYRIE" size={isExpanded ? 17 : 14} />,
        kindClass: 'is-faction-eyrie',
        statusClass: props.status ? `is-status-${props.status.toLowerCase()}` : '',
        items: null,
        questSuit: null,
      };
    }

    if (props.kind === 'VIZIER') {
      return {
        artUrl: EYRIE_VIZIER_ART,
        title: EYRIE_VIZIER_COPY.title,
        headBg: '#1d75a8',
        headText: '#ffffff',
        headBorder: '#0f4c75',
        category: 'Decreto · Pájaro Fijo',
        rule: EYRIE_VIZIER_COPY.rule,
        footLeft: 'No se descarta',
        badge: <SuitBadgeSvg suit="BIRD" size={isExpanded ? 18 : 14} />,
        kindClass: 'is-faction-eyrie',
        statusClass: '',
        items: null,
        questSuit: null,
      };
    }

    if (props.kind === 'CHARACTER') {
      const copy = VAGABOND_CHAR_CARD_COPY[props.characterId];
      const def = VAGABOND_CHARACTERS[props.characterId];
      return {
        artUrl: VAGABOND_CHAR_ART[props.characterId],
        title: CHARACTER_ES[props.characterId],
        headBg: '#374151',
        headText: '#fef3c7',
        headBorder: '#1f2937',
        category: `Personaje · ${copy.specialName}`,
        rule: copy.rule,
        footLeft: 'Iniciales:',
        badge: <FactionMeepleSvg faction="VAGABOND" size={isExpanded ? 17 : 14} />,
        kindClass: 'is-faction-vagabond',
        statusClass: '',
        items: def.startingItems,
        questSuit: null,
      };
    }

    const q = BASE_QUESTS.find((item) => item.id === props.questId)!;
    const header = CARD_HEADER_COLORS[q.suit];
    return {
      artUrl: getQuestArtUrl(props.questId),
      title: questNameEs(props.questId),
      headBg: header.bg,
      headText: header.text,
      headBorder: header.border,
      category: `Claro de ${SUIT_ES[q.suit].label}`,
      rule: `En un claro de ${SUIT_ES[q.suit].label}, agotás los 2 objetos requeridos para elegir +1 PV por misión de este palo o robar 2 cartas.`,
      footLeft: isExpanded ? 'Req:' : '',
      badge: <SuitBadgeSvg suit={q.suit} size={isExpanded ? 18 : 14} />,
      kindClass: 'is-faction-quest',
      statusClass: '',
      items: q.requiredItems,
      questSuit: q.suit,
    };
  })();

  useEffect(() => {
    setImgFailed(false);
  }, [meta.artUrl]);

  return (
    <div
      className={`root-card faction-card ${
        isExpanded ? 'is-expanded' : 'is-compact'
      } ${meta.kindClass} ${meta.statusClass} ${props.className ?? ''}`}
    >
      <div
        className="rc-head"
        style={{
          background: meta.headBg,
          color: meta.headText,
          borderBottomColor: meta.headBorder,
        }}
      >
        <span className="rc-suit-pill">{meta.badge}</span>
        <span className="rc-title">{meta.title}</span>
      </div>

      <div className="rc-art-window">
        {!imgFailed ? (
          <img
            src={meta.artUrl}
            alt={meta.title}
            className="rc-art-img"
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="rc-art-fallback">{meta.badge}</div>
        )}
      </div>

      <div className="rc-category-bar">
        {meta.questSuit && <SuitBadgeSvg suit={meta.questSuit} size={isExpanded ? 13 : 11} />}
        <span>{meta.category}</span>
      </div>

      {isExpanded && (
        <div className="rc-rules-box">
          <p>{meta.rule}</p>
        </div>
      )}

      <div className="rc-foot">
        {meta.footLeft && (
          <div className="rc-foot-left">
            <span className="fc-foot-text">{meta.footLeft}</span>
          </div>
        )}

        {meta.items && (
          <div className="fc-items-row">
            {meta.items.map((it, i) => (
              <ItemIconSvg key={`${it}-${i}`} type={it} size={isExpanded ? 16 : 13} />
            ))}
          </div>
        )}

        {props.kind === 'QUEST' && (
          <div className="rc-reward-seal">
            <span className="rc-vp-badge">+1 PV</span>
            <span className="rc-reward-or">o</span>
            <span className="rc-draw-badge">
              2 <DeckIconSvg size={11} />
              {isExpanded ? ' Cartas' : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
