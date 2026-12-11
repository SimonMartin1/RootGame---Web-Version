import React from 'react';
import type { FactionId } from '@root/engine';
import factionIconSheet from './iconos.webp';

export type FactionIconCrop = { x: number; y: number };

export const IMPLEMENTED_FACTION_ICON_CROPS: Record<FactionId, FactionIconCrop> = {
  MARQUISE: { x: 274, y: 541 },
  EYRIE: { x: 675, y: 541 },
  ALLIANCE: { x: 1075, y: 541 },
  VAGABOND: { x: 1477, y: 541 },
};

export const FactionPortraitIcon: React.FC<{
  crop: FactionIconCrop;
  className?: string;
  size?: number;
}> = ({ crop, className, size }) => (
  <svg
    className={className}
    viewBox={`${crop.x - 175} ${crop.y - 175} 350 350`}
    width={size}
    height={size}
    aria-hidden="true"
    focusable="false"
  >
    <image href={factionIconSheet} width="1752" height="2336" />
  </svg>
);

export const ImplementedFactionPortrait: React.FC<{
  faction: FactionId;
  className?: string;
  size?: number;
}> = ({ faction, ...props }) => (
  <FactionPortraitIcon crop={IMPLEMENTED_FACTION_ICON_CROPS[faction]} {...props} />
);
