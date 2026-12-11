import React, { useState } from 'react';
import { ALLIANCE_SYMPATHY_TRACK, getCardDef, type PlayerView } from '@root/engine';
import { audioManager } from '../../ui/audio.js';
import { CARD_BACK_URL } from '../../ui/cardMeta.js';
import { cardNameEs, SUIT_ES } from '../../ui/i18n.js';
import { FactionCrestImg, SuitBadgeSvg } from '../../ui/icons.js';
import { BUILDING_SPRITE, CREST_SPRITE, MEEPLE_SPRITE, TOKEN_SPRITES } from '../../ui/sprites.js';
import { MatCraftedTray } from './MatCraftedTray.js';
import { rectFromEl, type MatCardPreview } from './matTypes.js';

interface AllianceMatBoardProps {
  view: PlayerView;
  mode: 'expanded' | 'peek';
  onHoverCard: (preview: MatCardPreview | null) => void;
}

export const AllianceMatBoard: React.FC<AllianceMatBoardProps> = ({
  view,
  mode,
  onHoverCard,
}) => {
  const [showSupporters, setShowSupporters] = useState(true);
  const wa = view.factions.alliance;
  if (!wa) return null;

  const waPlayer = Object.values(view.players).find((p) => p.faction === 'ALLIANCE');
  const placedSympathy = 10 - wa.sympathyRemaining;
  const bases = (['FOX', 'RABBIT', 'MOUSE'] as const).map((suit) => ({
    suit,
    built: !wa.basesRemaining[suit],
  }));

  if (mode === 'peek') {
    return (
      <div className="mat-peek-panoramic">
        <div className="mat-peek-brand">
          <FactionCrestImg faction="ALLIANCE" height={34} />
          <div className="mpb-text">
            <strong className="mat-gilt-title">ALIANZA DEL BOSQUE</strong>
            <span>{waPlayer?.vp !== null && waPlayer ? `${waPlayer.vp} PV` : 'Coal.'}</span>
          </div>
        </div>

        <div className="mat-peek-pills-row">
          <div className="mat-peek-stat-pill">
            <span>Partidarios:</span>
            <strong>{wa.supportersCount}</strong>
          </div>
          <div className="mat-peek-stat-pill">
            <img src={MEEPLE_SPRITE.ALLIANCE} width={15} height={15} className="sprite-img" alt="" />
            <span>Oficiales:</span>
            <strong>{wa.officers}</strong>
          </div>
          <div className="mat-peek-stat-pill">
            <span>Bases:</span>
            {bases.map((b) => (
              <span key={b.suit} className={`wa-peek-base ${b.built ? 'is-built' : ''}`}>
                <SuitBadgeSvg suit={b.suit} size={12} />
              </span>
            ))}
          </div>
          <div className="mat-peek-stat-pill">
            <img src={TOKEN_SPRITES.sympathy} width={15} height={15} className="sprite-img" alt="" />
            <strong>{placedSympathy}/10</strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panoramic-eyrie-grid">
      {/* Left: Crest Banner + Warm Parchment Supporters Stack */}
      <div className="mat-left-column">
        <div className="mat-crest-banner">
          <FactionCrestImg faction="ALLIANCE" height={34} />
          <strong className="mat-gilt-title">ALIANZA DEL BOSQUE</strong>
          {waPlayer && (
            <span className="mat-gilt-vp">
              {waPlayer.vp !== null ? `${waPlayer.vp} PV` : 'Coal.'}
            </span>
          )}
        </div>

        <div className="mat-parchment-plaque wa-portrait-supporters-plaque">
          <div className="faction-portrait-card is-alliance" title="Retrato de la Alianza del Bosque">
            <div className="fpc-bar">Alianza</div>
            <div className="fpc-art-wrap">
              <img src={CREST_SPRITE.ALLIANCE} alt="Alianza del Bosque" className="fpc-art" />
            </div>
            <div className="fpc-sub">Simpatía &amp; Guerrilla</div>
          </div>

          <div className="wa-supporters-col">
            <div className="wa-zone-head">
              <span className="plaque-subhead">Partidarios ({wa.supportersCount})</span>
              {wa.supporters && wa.supporters.length > 0 && (
                <button
                  type="button"
                  className="mini-parchment-btn"
                  onClick={() => {
                    audioManager.playSfx('uiClickSecondary');
                    setShowSupporters((v) => !v);
                  }}
                >
                  {showSupporters ? 'Ocultar' : 'Ver'}
                </button>
              )}
            </div>

            {wa.supporters && showSupporters ? (
              <div className="wa-supporter-pills">
                {wa.supporters.length === 0 ? (
                  <span className="muted-note">Sin partidarios</span>
                ) : (
                  wa.supporters.map((cId, i) => {
                    const suit = getCardDef(cId).suit;
                    return (
                      <div
                        key={`${cId}-${i}`}
                        className="edc-card-tab"
                        style={{ background: SUIT_ES[suit].bg, borderColor: SUIT_ES[suit].color }}
                        onMouseEnter={(e) =>
                          onHoverCard({ kind: 'DECK', cardId: cId, rect: rectFromEl(e.currentTarget) })
                        }
                        onMouseLeave={() => onHoverCard(null)}
                      >
                        <SuitBadgeSvg suit={suit} size={11} />
                        <span className="edc-card-name">{cardNameEs(cId)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="wa-facedown-stack" title="Mazo oculto de Partidarios">
                <img src={CARD_BACK_URL} alt="Mazo de Partidarios" className="wa-back-img" />
                <span className="wa-stack-badge">{wa.supportersCount}</span>
              </div>
            )}

            <div className="passive-warrior-line">
              Reserva: <strong>{wa.warriorSupply}</strong> guerr.
            </div>
          </div>
        </div>
      </div>

      {/* Center: Top Bases+Officers | Middle Sympathy Track | Bottom Crafted Tray */}
      <div className="mat-center-column">
        <div className="mat-ornate-title">
          <span className="mot-line" />
          <strong>BASES, OFICIALES Y SIMPATÍA</strong>
          <span className="mot-line" />
        </div>

        <div className="wa-top-bases-officers">
          <div className="wa-bases-row">
            {bases.map((b) => (
              <div
                key={b.suit}
                className={`wa-base-slot ${b.built ? 'is-active' : 'is-unbuilt'}`}
                style={{ borderColor: SUIT_ES[b.suit].color }}
                title={
                  b.built
                    ? `Base ${SUIT_ES[b.suit].label} desplegada en el mapa`
                    : `Base ${SUIT_ES[b.suit].label} lista en tablero`
                }
              >
                <SuitBadgeSvg suit={b.suit} size={14} />
                {!b.built ? (
                  <img
                    src={BUILDING_SPRITE.ALLIANCE_BASE_FOX}
                    alt=""
                    className="sprite-img wa-base-piece"
                    draggable={false}
                  />
                ) : (
                  <span className="wa-base-active-txt">En mapa</span>
                )}
              </div>
            ))}
          </div>

          <div className="mat-parchment-plaque wa-officers-plaque">
            <div className="wa-zone-head">
              <span className="plaque-subhead">Oficiales</span>
              <strong>{wa.officers}</strong>
            </div>
            <div className="wa-officers-meeples">
              {wa.officers === 0 ? (
                <span className="muted-note">Sin oficiales</span>
              ) : (
                <>
                  {Array.from({ length: Math.min(wa.officers, 8) }).map((_, i) => (
                    <img
                      key={i}
                      src={MEEPLE_SPRITE.ALLIANCE}
                      width={16}
                      height={16}
                      className="sprite-img"
                      alt=""
                    />
                  ))}
                  {wa.officers > 8 && <strong>+{wa.officers - 8}</strong>}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mat-parchment-plaque wa-sympathy-plaque">
          <div className="wa-sympathy-grid-10">
            {ALLIANCE_SYMPATHY_TRACK.map((slot, idx) => {
              const isPlaced = idx < placedSympathy;
              return (
                <div
                  key={slot.index}
                  className={`ert-slot wa-sym-compact ${isPlaced ? 'is-revealed' : 'has-piece'}`}
                  title={`Simpatía #${slot.index}: costo ${slot.supporterCost} Partidario(s), +${slot.vp} PV`}
                >
                  <div className="ert-piece-zone">
                    {!isPlaced ? (
                      <img
                        src={TOKEN_SPRITES.sympathy}
                        alt=""
                        className="sprite-img ert-piece-overlay"
                        draggable={false}
                      />
                    ) : (
                      <span className="mq-built-check">✓</span>
                    )}
                  </div>
                  <div className="ert-values-bar">
                    <span>{slot.supporterCost}P</span>
                    <strong>+{slot.vp}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <MatCraftedTray view={view} faction="ALLIANCE" onHoverCard={onHoverCard} />
      </div>
    </div>
  );
};
