import React from 'react';
import { MARQUISE_BUILDING_TRACK, type BuildingType, type PlayerView } from '@root/engine';
import { DeckIconSvg, FactionCrestImg } from '../../ui/icons.js';
import { BUILDING_SPRITE, CREST_SPRITE, TOKEN_SPRITES } from '../../ui/sprites.js';
import { MatCraftedTray } from './MatCraftedTray.js';
import type { MatCardPreview } from './matTypes.js';

interface MarquiseMatBoardProps {
  view: PlayerView;
  mode: 'expanded' | 'peek';
  onHoverCard: (preview: MatCardPreview | null) => void;
}

const TRACK_ROWS: Array<{
  label: string;
  buildingType: BuildingType;
  key: 'sawmill' | 'workshop' | 'recruiter';
  vpKey: 'sawmillVp' | 'workshopVp' | 'recruiterVp';
}> = [
  { label: 'Aserraderos', buildingType: 'MARQUISE_SAWMILL', key: 'sawmill', vpKey: 'sawmillVp' },
  { label: 'Talleres', buildingType: 'MARQUISE_WORKSHOP', key: 'workshop', vpKey: 'workshopVp' },
  { label: 'Reclutadores', buildingType: 'MARQUISE_RECRUITER', key: 'recruiter', vpKey: 'recruiterVp' },
];

export const MarquiseMatBoard: React.FC<MarquiseMatBoardProps> = ({
  view,
  mode,
  onHoverCard,
}) => {
  const mq = view.factions.marquise;
  if (!mq) return null;

  const mqPlayer = Object.values(view.players).find((p) => p.faction === 'MARQUISE');

  if (mode === 'peek') {
    return (
      <div className="mat-peek-panoramic">
        <div className="mat-peek-brand">
          <FactionCrestImg faction="MARQUISE" height={34} />
          <div className="mpb-text">
            <strong className="mat-gilt-title">MARQUESADO GATUNO</strong>
            <span>{mqPlayer?.vp !== null && mqPlayer ? `${mqPlayer.vp} PV` : 'Coal.'}</span>
          </div>
        </div>

        <div className="mat-peek-pills-row">
          {TRACK_ROWS.map((row) => {
            const built = 6 - mq.buildingsRemaining[row.key];
            const nextCost = built < 6 ? MARQUISE_BUILDING_TRACK[built]!.woodCost : null;
            return (
              <div key={row.key} className="mat-peek-stat-pill">
                <img src={BUILDING_SPRITE[row.buildingType]} width={16} height={16} className="sprite-img" alt="" />
                <span>{row.label}:</span>
                <strong>{built}/6</strong>
                {nextCost !== null && (
                  <span className="mps-cost">
                    ({nextCost}
                    <img src={TOKEN_SPRITES.wood} width={11} height={11} className="sprite-img" alt="" />)
                  </span>
                )}
              </div>
            );
          })}
          <div className="mat-peek-stat-pill">
            <img src={TOKEN_SPRITES.wood} width={15} height={15} className="sprite-img" alt="" />
            <strong>{mq.woodSupply}/8</strong>
          </div>
          <div className="mat-peek-stat-pill">
            <img src={TOKEN_SPRITES.keep} width={15} height={15} className="sprite-img" alt="" />
            <strong>{mq.keepDestroyed ? 'Sin Fort.' : 'Fortaleza'}</strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panoramic-eyrie-grid">
      {/* Left: Crest Banner + Warm Parchment Reserve & Passives Plaque */}
      <div className="mat-left-column">
        <div className="mat-crest-banner">
          <FactionCrestImg faction="MARQUISE" height={34} />
          <strong className="mat-gilt-title">MARQUESADO GATUNO</strong>
          {mqPlayer && (
            <span className="mat-gilt-vp">
              {mqPlayer.vp !== null ? `${mqPlayer.vp} PV` : 'Coal.'}
            </span>
          )}
        </div>

        <div className="mat-parchment-plaque mq-left-portrait-plaque">
          <div className="faction-portrait-card is-marquise" title="Retrato del Marquesado Gatuno">
            <div className="fpc-bar">Marquesa</div>
            <div className="fpc-art-wrap">
              <img src={CREST_SPRITE.MARQUISE} alt="Marquesado Gatuno" className="fpc-art" />
            </div>
            <div className="fpc-sub">Industria &amp; Control</div>
          </div>

          <div className="mq-passives-stack">
            <span className="plaque-subhead">Suministro y Pasivas</span>
            <div
              className={`passive-plaque-item ${mq.keepDestroyed ? 'is-lost' : ''}`}
              title="La Fortaleza: Ningún rival puede colocar piezas en el claro de la Fortaleza mientras siga en pie."
            >
              <img src={TOKEN_SPRITES.keep} width={20} height={20} className="sprite-img" alt="" />
              <div>
                <strong>La Fortaleza</strong>
                <span>{mq.keepDestroyed ? 'Destruida' : 'Activa en mapa'}</span>
              </div>
            </div>

            <div
              className="passive-plaque-item"
              title="Hospitales de Campaña: Gastá 1 carta del palo del claro para rescatar guerreros caídos a la Fortaleza."
            >
              <img src={CREST_SPRITE.MARQUISE} width={20} height={20} className="sprite-img" alt="" />
              <div>
                <strong>Hospitales</strong>
                <span>Rescate con carta</span>
              </div>
            </div>

            <div className="mq-supply-bars">
              <div className="mq-supply-chip">
                <img src={TOKEN_SPRITES.wood} width={14} height={14} className="sprite-img" alt="" />
                <span>Madera</span>
                <strong>{mq.woodSupply}/8</strong>
              </div>
              <div className="mq-supply-chip">
                <span>Guerr.</span>
                <strong>{mq.warriorSupply}/25</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Center: Parchment Building Tracks + Bottom Crafted Tray */}
      <div className="mat-center-column">
        <div className="mat-ornate-title">
          <span className="mot-line" />
          <strong>EDIFICIOS DEL BOSQUE</strong>
          <span className="mot-line" />
        </div>

        <div className="mat-parchment-plaque mq-tracks-plaque">
          {TRACK_ROWS.map((row) => {
            const built = 6 - mq.buildingsRemaining[row.key];
            return (
              <div key={row.key} className="mq-track-row">
                <div className="mq-track-label">
                  <img
                    src={BUILDING_SPRITE[row.buildingType]}
                    width={17}
                    height={17}
                    className="sprite-img"
                    alt=""
                  />
                  <span>{row.label}</span>
                </div>
                <div className="mq-track-slots">
                  {MARQUISE_BUILDING_TRACK.map((slot, idx) => {
                    const isBuilt = idx < built;
                    const isNext = idx === built;
                    const hasDraw = row.key === 'recruiter' && slot.recruiterDrawBonus > 0;
                    return (
                      <div
                        key={slot.column}
                        className={`mq-slot ${isBuilt ? 'is-revealed' : 'has-piece'} ${
                          isNext ? 'is-next' : ''
                        }`}
                        title={`${row.label} #${slot.column}: cuesta ${slot.woodCost} Madera, da +${slot[row.vpKey]} PV${
                          hasDraw ? ', +1 carta' : ''
                        }`}
                      >
                        <div className="mq-slot-piece-zone">
                          {!isBuilt ? (
                            <img
                              src={BUILDING_SPRITE[row.buildingType]}
                              alt=""
                              className="sprite-img mq-piece-overlay"
                              draggable={false}
                            />
                          ) : (
                            <span className="mq-built-check">✓</span>
                          )}
                        </div>
                        <div className="mq-slot-values-bar">
                          <span className="mq-cost">
                            {slot.woodCost}
                            <img src={TOKEN_SPRITES.wood} width={9} height={9} className="sprite-img" alt="" />
                          </span>
                          <strong>+{slot[row.vpKey]}</strong>
                          {hasDraw && <DeckIconSvg size={9} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <MatCraftedTray view={view} faction="MARQUISE" onHoverCard={onHoverCard} />
      </div>
    </div>
  );
};
