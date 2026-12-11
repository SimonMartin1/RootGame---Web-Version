import React from 'react';
import type { ClearingId, ClearingSuit, FactionId, ForestId, RedactedClearingSlot } from '@root/engine';
import { BUILDING_ES, FACTION_ES } from './i18n.js';
import {
  BUILDING_SPRITE,
  getMeepleSprite,
  MEEPLE_SPRITE,
  SUIT_MEDALLION_SPRITE,
  TOKEN_SPRITES,
} from './sprites.js';

export const AUTUMN_VIEWBOX = { width: 1500, height: 1000 } as const;
export const CLEARING_ELLIPSE = { rx: 95.6, ry: 81.25 } as const;

export const AUTUMN_CLEARING_COORDS: Record<ClearingId, { x: number; y: number }> = {
  C1: { x: 206, y: 159 },
  C2: { x: 1311, y: 220 },
  C3: { x: 1243, y: 868 },
  C4: { x: 168, y: 819 },
  C5: { x: 830, y: 115 },
  C6: { x: 1369, y: 536 },
  C7: { x: 853, y: 776 },
  C8: { x: 548, y: 898 },
  C9: { x: 140, y: 448 },
  C10: { x: 641, y: 324 },
  C11: { x: 965, y: 491 },
  C12: { x: 475, y: 579 },
};

export const AUTUMN_FOREST_COORDS: Record<ForestId, { x: number; y: number }> = {
  F1: { x: 925, y: 278 },
  F2: { x: 368, y: 382 },
  F3: { x: 254, y: 632 },
  F4: { x: 648, y: 718 },
  F5: { x: 998, y: 742 },
  F6: { x: 1138, y: 650 },
  F7: { x: 702, y: 468 },
};

// Closed SVG paths tracing the 7 woodland pockets cleanly between dirt roads on autumn-bg.webp (1500x1000)
export const AUTUMN_FOREST_PATHS: Record<ForestId, string> = {
  F1: 'M 305 170 L 580 155 L 705 148 L 718 200 L 580 232 L 325 235 Z M 748 252 L 875 215 L 922 168 L 1165 218 L 1160 265 L 1018 400 L 942 365 L 775 318 Z',
  F2: 'M 218 258 L 322 246 L 485 268 L 535 378 L 495 478 L 405 512 L 245 458 L 198 370 Z',
  F3: 'M 176 538 L 372 580 L 352 632 L 240 732 L 178 730 Z',
  F4: 'M 582 608 L 845 552 L 820 652 L 762 718 L 738 764 L 620 808 L 560 792 L 512 688 Z M 275 765 L 415 660 L 482 695 L 492 795 L 425 878 L 285 848 Z',
  F5: 'M 915 602 L 962 590 L 1112 820 L 1096 854 L 958 804 L 916 700 Z',
  F6: 'M 1042 560 L 1228 575 L 1255 628 L 1192 762 L 1152 768 L 1022 594 Z',
  F7: 'M 538 518 L 602 414 L 732 372 L 860 440 L 845 504 L 568 548 Z M 1068 456 L 1220 318 L 1272 332 L 1292 456 L 1246 496 L 1072 488 Z',
};

export const MapSvgDefs: React.FC = () => (
  <defs>
    <radialGradient id="boardVignette" cx="50%" cy="50%" r="72%">
      <stop offset="68%" stopColor="#1b120b" stopOpacity="0" />
      <stop offset="100%" stopColor="#1b120b" stopOpacity="0.28" />
    </radialGradient>

    <filter id="softShadow" x="-16%" y="-16%" width="132%" height="132%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.8" floodColor="#18130d" floodOpacity="0.42" />
    </filter>

    <filter id="pieceShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#18130d" floodOpacity="0.45" />
    </filter>

    <filter id="vagabondHalo" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#fde047" floodOpacity="0.9" />
    </filter>

    <marker
      id="moveArrowHead"
      viewBox="0 0 12 12"
      refX="9"
      refY="6"
      markerWidth="7"
      markerHeight="7"
      orient="auto-start-reverse"
    >
      <path d="M 1 1 L 11 6 L 1 11 z" fill="#facc15" stroke="#2b241c" strokeWidth="1" />
    </marker>
  </defs>
);

export const ClearingSuitGlyph: React.FC<{ suit: ClearingSuit }> = ({ suit }) => (
  <image
    href={SUIT_MEDALLION_SPRITE[suit]}
    x="-21"
    y="-21"
    width="42"
    height="42"
    preserveAspectRatio="xMidYMid meet"
    filter="url(#pieceShadow)"
  />
);

export const BoardBuildingSvg: React.FC<{
  slot: RedactedClearingSlot;
  ownerFaction?: FactionId;
}> = ({ slot, ownerFaction }) => {
  if (slot.kind === 'EMPTY') {
    return (
      <g>
        <title>Espacio de construcción libre</title>
        <rect
          x="1.5"
          y="1.5"
          width="39"
          height="39"
          rx="6"
          fill="rgba(244, 232, 193, 0.85)"
          stroke="#4a3219"
          strokeWidth="2.4"
        />
        <rect
          x="5.5"
          y="5.5"
          width="31"
          height="31"
          rx="4"
          fill="none"
          stroke="#8c6c43"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      </g>
    );
  }

  if (slot.kind === 'RUIN') {
    return (
      <g filter="url(#pieceShadow)">
        <title>Ruina antigua (el Vagabundo puede explorar)</title>
        <image
          href={TOKEN_SPRITES.slotEmpty}
          width="42"
          height="42"
          opacity="0.72"
          preserveAspectRatio="xMidYMid meet"
        />
        <image
          href={TOKEN_SPRITES.ruin}
          x="-2"
          y="-2"
          width="46"
          height="46"
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    );
  }

  const color = ownerFaction ? FACTION_ES[ownerFaction].color : '#78716c';
  const type = slot.type;

  return (
    <g filter="url(#pieceShadow)">
      <title>{BUILDING_ES[type]}</title>
      <rect
        x="1"
        y="2"
        width="40"
        height="38"
        rx="7"
        fill="#faf4e8"
        fillOpacity="0.54"
        stroke={color}
        strokeWidth="2.2"
      />
      <image
        href={BUILDING_SPRITE[type]}
        x="-6"
        y="-8"
        width="54"
        height="54"
        preserveAspectRatio="xMidYMid meet"
      />
    </g>
  );
};

export const BoardTokenSvg: React.FC<{
  kind: 'KEEP' | 'WOOD' | 'SYMPATHY';
  count?: number;
}> = ({ kind, count = 1 }) => {
  if (kind === 'KEEP') {
    return (
      <g filter="url(#pieceShadow)">
        <title>Fortaleza del Marquesado</title>
        <image
          href={TOKEN_SPRITES.keep}
          x="-22"
          y="-22"
          width="44"
          height="44"
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    );
  }
  if (kind === 'WOOD') {
    return (
      <g filter="url(#pieceShadow)">
        <title>Madera ({count})</title>
        <image
          href={TOKEN_SPRITES.wood}
          x="-20"
          y="-18"
          width="40"
          height="36"
          preserveAspectRatio="xMidYMid meet"
        />
        {count > 1 && (
          <g transform="translate(15, -12)">
            <circle r="9.5" fill="#2b241c" stroke="#f5e7c6" strokeWidth="1.4" />
            <text y="4" textAnchor="middle" fill="#fef3c7" fontSize="12.5" fontWeight="900">
              {count}
            </text>
          </g>
        )}
      </g>
    );
  }
  return (
    <g filter="url(#pieceShadow)">
      <title>Ficha de Simpatía de la Alianza</title>
      <image
        href={TOKEN_SPRITES.sympathy}
        x="-18"
        y="-18"
        width="36"
        height="36"
        preserveAspectRatio="xMidYMid meet"
      />
    </g>
  );
};

export const BoardMeepleBadgeSvg: React.FC<{
  faction: FactionId;
  count?: number;
}> = ({ faction, count }) => {
  const meta = FACTION_ES[faction];
  const isVagabond = faction === 'VAGABOND';

  if (isVagabond) {
    return (
      <g filter="url(#vagabondHalo)">
        <title>El Vagabundo (Peón único)</title>
        <circle
          cx="0"
          cy="-2"
          r="28"
          fill="#374151"
          fillOpacity="0.82"
          stroke="#f59e0b"
          strokeWidth="2.6"
        />
        <image
          href={MEEPLE_SPRITE.VAGABOND}
          x="-29"
          y="-31"
          width="58"
          height="58"
          preserveAspectRatio="xMidYMid meet"
        />
        <g transform="translate(16, 17)">
          <rect
            x="-15"
            y="-10"
            width="30"
            height="19"
            rx="9.5"
            fill="#374151"
            stroke="#fbbf24"
            strokeWidth="1.9"
          />
          <text x="0" y="4" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="900">
            VB
          </text>
        </g>
      </g>
    );
  }

  const warriorCount = count ?? 1;
  const spriteHref = getMeepleSprite(faction, warriorCount);
  const imgBox =
    warriorCount >= 4
      ? { x: -42, y: -32, width: 84, height: 60, pillX: 26, pillY: 15 }
      : warriorCount === 3
        ? { x: -39, y: -28, width: 78, height: 52, pillX: 24, pillY: 14 }
        : warriorCount === 2
          ? { x: -36, y: -26, width: 72, height: 48, pillX: 22, pillY: 13 }
          : { x: -27, y: -29, width: 54, height: 54, pillX: 17, pillY: 13 };

  // Distinct colorblind-friendly pill shapes + sigla + large warrior count
  return (
    <g filter="url(#pieceShadow)">
      <title>{`${meta.name}: ${warriorCount}`}</title>
      <image
        href={spriteHref}
        x={imgBox.x}
        y={imgBox.y}
        width={imgBox.width}
        height={imgBox.height}
        preserveAspectRatio="xMidYMid meet"
      />
      <g transform={`translate(${imgBox.pillX}, ${imgBox.pillY})`}>
        <rect
          x="-18"
          y="-12"
          width="38"
          height="24"
          rx={faction === 'MARQUISE' ? 4 : faction === 'EYRIE' ? 11 : 7}
          fill={meta.color}
          stroke="#2b241c"
          strokeWidth="2"
        />
        <text x="-5" y="5" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="900">
          {warriorCount}
        </text>
        <text x="10.5" y="4" textAnchor="middle" fill="#fef3c7" fontSize="9" fontWeight="800">
          {meta.short[0]}
        </text>
      </g>
    </g>
  );
};
