import React from 'react';
import type { BuildingType, FactionId, ItemType, Suit } from '@root/engine';
import {
  BUILDING_SPRITE,
  CREST_SPRITE,
  ITEM_SPRITE,
  MEEPLE_SPRITE,
  SUIT_MEDALLION_SPRITE,
  TOKEN_SPRITES,
} from './sprites.js';

export const SuitBadgeSvg: React.FC<{ suit: Suit; size?: number }> = ({ suit, size = 20 }) => (
  <img
    src={SUIT_MEDALLION_SPRITE[suit]}
    style={{ width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img"
    alt=""
    draggable={false}
  />
);

export const FactionMeepleSvg: React.FC<{ faction: FactionId; size?: number }> = ({
  faction,
  size = 26,
}) => (
  <img
    src={MEEPLE_SPRITE[faction]}
    style={{ height: `${size}px`, width: 'auto', objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img"
    alt=""
    draggable={false}
  />
);

export const FactionCrestImg: React.FC<{ faction: FactionId; height?: number }> = ({
  faction,
  height = 84,
}) => (
  <img
    src={CREST_SPRITE[faction]}
    style={{ height: `${height}px`, width: 'auto', objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img crest-img"
    alt={faction}
    draggable={false}
  />
);

export const BuildingGlyphSvg: React.FC<{ type: BuildingType; size?: number }> = ({
  type,
  size = 20,
}) => (
  <img
    src={BUILDING_SPRITE[type]}
    style={{ width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img"
    alt={type}
    draggable={false}
  />
);

export const ItemIconSvg: React.FC<{ type: ItemType; size?: number }> = ({ type, size = 18 }) => {
  const sprite = ITEM_SPRITE[type];
  if (sprite) {
    return (
      <img
        src={sprite}
        style={{ width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: 0 }}
        className="sprite-img"
        alt={type}
        draggable={false}
      />
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label={type}>
      <rect x="1.5" y="1.5" width="21" height="21" rx="4.5" fill="#f5e7c6" stroke="#2b241c" strokeWidth="1.5" />
      <g stroke="#2b241c" strokeWidth="1.1" strokeLinejoin="round">
        <path d="M10.5 12.5h3l-1 6.5h-1z" fill="#78350f" />
        <path d="M12 4.5c2.2 2 3.2 4 2 6.2a2.5 2.5 0 0 1-4 0c-1.2-2.2-.2-4.2 2-6.2z" fill="#f97316" />
        <path d="M12 7c1 1.1 1.4 2.1.8 3.2a1.1 1.1 0 0 1-1.6 0c-.6-1.1-.2-2.1.8-3.2z" fill="#fde047" stroke="none" />
      </g>
    </svg>
  );
};

export const DeckIconSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6" y="4" width="12" height="16" rx="2" fill="#d6c3a1" stroke="#2b241c" strokeWidth="1.6" />
    <rect x="4" y="6" width="12" height="16" rx="2" fill="#faf4e8" stroke="#2b241c" strokeWidth="1.6" />
    <path d="M10 10.5l2.5 3.5-2.5 3.5L7.5 14z" fill="#b45309" />
  </svg>
);

export const DiscardIconSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="6" width="12" height="15" rx="2" transform="rotate(-8 10 13)" fill="#e7d7b8" stroke="#2b241c" strokeWidth="1.5" />
    <rect x="8" y="4" width="12" height="15" rx="2" transform="rotate(6 14 11)" fill="#faf4e8" stroke="#2b241c" strokeWidth="1.5" />
    <path d="M11 10l5 5M16 10l-5 5" stroke="#b91c1c" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const CrownIconSvg: React.FC<{ size?: number; color?: string }> = ({
  size = 16,
}) => (
  <img
    src={TOKEN_SPRITES.crown}
    style={{ width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img"
    alt=""
    draggable={false}
  />
);

export const SwordIconSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <img
    src={TOKEN_SPRITES.battle}
    style={{ width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: 0 }}
    className="sprite-img"
    alt=""
    draggable={false}
  />
);

export const UndoIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

export const BotIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <line x1="12" y1="3" x2="12" y2="6.5" stroke="#2b241c" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="3" r="1.5" fill="#f59e0b" stroke="#2b241c" strokeWidth="1.2" />
    <rect x="4" y="6.5" width="16" height="13" rx="3.5" fill="#e2d5bd" stroke="#2b241c" strokeWidth="1.7" />
    <circle cx="9.2" cy="12.5" r="1.5" fill="#2b241c" />
    <circle cx="14.8" cy="12.5" r="1.5" fill="#2b241c" />
    <path d="M9 16.2h6" stroke="#2b241c" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const ChatIconSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M4 5.5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"
      fill="#faf4e8"
      stroke="#2b241c"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <line x1="7" y1="10" x2="17" y2="10" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="7" y1="13.5" x2="14" y2="13.5" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const TrophyIconSvg: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M7 4h10v6a5 5 0 0 1-10 0z"
      fill="#fbbf24"
      stroke="#2b241c"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M7 6H4.5a2 2 0 0 0-2 2v1a3.5 3.5 0 0 0 3.5 3.5H7M17 6h2.5a2 2 0 0 1 2 2v1a3.5 3.5 0 0 1-3.5 3.5H17" fill="none" stroke="#2b241c" strokeWidth="1.6" />
    <line x1="12" y1="15" x2="12" y2="19" stroke="#2b241c" strokeWidth="2" />
    <rect x="8" y="19" width="8" height="2.5" rx="1" fill="#d97706" stroke="#2b241c" strokeWidth="1.5" />
  </svg>
);

export const BookIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
);

export const ClockIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15.5 14" />
  </svg>
);

export const EyeIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const CopyIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const CheckIconSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const CardArtSvg: React.FC<{
  kind: string;
  suit: Suit;
  itemType?: ItemType;
}> = ({ kind, suit, itemType }) => {
  if (kind === 'ITEM' && itemType) {
    return (
      <div className="hc-art">
        <ItemIconSvg type={itemType} size={26} />
      </div>
    );
  }
  if (kind === 'AMBUSH') {
    return (
      <div className="hc-art">
        <SwordIconSvg size={24} />
      </div>
    );
  }
  if (kind === 'DOMINANCE') {
    return (
      <div className="hc-art">
        <CrownIconSvg size={24} />
      </div>
    );
  }
  if (kind === 'PERSISTENT') {
    return (
      <div className="hc-art">
        <img
          src={TOKEN_SPRITES.decree}
          width={24}
          height={24}
          className="sprite-img"
          alt=""
          draggable={false}
        />
      </div>
    );
  }
  return (
    <div className="hc-art">
      <SuitBadgeSvg suit={suit} size={22} />
    </div>
  );
};

export const PhaseBannerArtSvg: React.FC<{ phase: 'BIRDSONG' | 'DAYLIGHT' | 'EVENING' }> = ({
  phase,
}) => {
  if (phase === 'BIRDSONG') {
    return (
      <svg className="phase-art-svg" viewBox="0 0 220 34" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="pb-bird-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="65%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <rect width="220" height="34" fill="url(#pb-bird-sky)" />
        <circle cx="176" cy="24" r="14" fill="#fffbeb" opacity="0.72" />
        <path d="M130 34 Q165 14 220 26 L220 34 Z" fill="#b45309" opacity="0.24" />
        <path d="M150 9 Q175 18 212 12" fill="none" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
        <circle cx="195" cy="14" r="2.2" fill="#78350f" opacity="0.55" />
      </svg>
    );
  }
  if (phase === 'DAYLIGHT') {
    return (
      <svg className="phase-art-svg" viewBox="0 0 220 34" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="pb-day-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="60%" stopColor="#93c5fd" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
        </defs>
        <rect width="220" height="34" fill="url(#pb-day-sky)" />
        <ellipse cx="184" cy="12" rx="18" ry="6" fill="#fff" opacity="0.65" />
        <ellipse cx="155" cy="20" rx="12" ry="4" fill="#fff" opacity="0.5" />
        <path d="M125 34 Q162 20 220 28 L220 34 Z" fill="#1e40af" opacity="0.16" />
        <path d="M168 6l6-2-2 6z" fill="#16a34a" opacity="0.6" />
      </svg>
    );
  }
  return (
    <svg className="phase-art-svg" viewBox="0 0 220 34" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="pb-eve-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fed7aa" />
          <stop offset="55%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#c2410c" />
        </linearGradient>
      </defs>
      <rect width="220" height="34" fill="url(#pb-eve-sky)" />
      <circle cx="182" cy="26" r="10" fill="#fde047" opacity="0.7" />
      <path d="M135 34 Q175 18 220 29 L220 34 Z" fill="#431407" opacity="0.28" />
      <polygon points="164,34 169,20 174,34" fill="#431407" opacity="0.32" />
      <polygon points="196,34 202,17 208,34" fill="#431407" opacity="0.32" />
    </svg>
  );
};
