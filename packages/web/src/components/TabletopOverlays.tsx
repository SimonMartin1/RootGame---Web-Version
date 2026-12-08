import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getCardDef } from '@root/engine';
import { useGameStore } from '../store.js';
import { CARD_KIND_ES, cardNameEs, clearingNum, FACTION_ES, pluralEs, SUIT_ES } from '../ui/i18n.js';
import {
  CardArtSvg,
  DeckIconSvg,
  FactionCrestImg,
  FactionMeepleSvg,
  SuitBadgeSvg,
  SwordIconSvg,
} from '../ui/icons.js';
import { AUTUMN_CLEARING_COORDS } from '../ui/mapSprites.js';
import { TOKEN_SPRITES } from '../ui/sprites.js';

export const TabletopOverlays: React.FC = () => {
  const activeBeat = useGameStore((s) => s.activeBeat);
  const animationSpeed = useGameStore((s) => s.animationSpeed);
  const battleOverlay = useGameStore((s) => s.battleOverlay);
  const skipPlayback = useGameStore((s) => s.skipPlayback);
  const dismissBattleOverlay = useGameStore((s) => s.dismissBattleOverlay);

  const speedFactor = animationSpeed === '2x' ? 0.5 : 1;

  const isT1 = activeBeat?.tier === 'T1';
  const isT2 = activeBeat?.tier === 'T2';

  let battleStyle: React.CSSProperties | undefined;
  if (battleOverlay) {
    const coords = AUTUMN_CLEARING_COORDS[battleOverlay.clearingId];
    const normX = coords.x / 1500;
    const normY = coords.y / 1000;
    // Framed window cutout coordinates centered in viewport at default camera
    const cxPct = 19 + normX * 62;
    const cyPct = 14 + normY * 72;
    const placeRight = normX < 0.52;
    const leftPct = Math.max(14, Math.min(72, placeRight ? cxPct + 6 : cxPct - 22));
    const topPct = Math.max(16, Math.min(56, cyPct - 8));
    battleStyle = { left: `${leftPct.toFixed(1)}%`, top: `${topPct.toFixed(1)}%` };
  }

  return (
    <div className="tabletop-overlays" aria-live="polite">
      {/* T1 Cinematic Scrim + Horizontal Faction Banner (click or Space to skip) */}
      <AnimatePresence>
        {isT1 && activeBeat && activeBeat.tier === 'T1' && (
          <motion.div
            key={activeBeat.id}
            className="t1-cinematic-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={skipPlayback}
            title="Hacé clic o presioná Espacio para continuar"
          >
            <motion.div
              className="announcer-banner"
              style={{ borderColor: FACTION_ES[activeBeat.faction].color }}
              initial={{ y: -24, scale: 0.94, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: -14, scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            >
              <div className="announcer-crest">
                <FactionCrestImg faction={activeBeat.faction} height={70} />
              </div>
              <div className="announcer-text">
                <div
                  className="announcer-title"
                  style={{ color: FACTION_ES[activeBeat.faction].color }}
                >
                  {activeBeat.title}
                </div>
                <div className="announcer-sub">{activeBeat.subtitle}</div>
              </div>
              <span className="announcer-skip-hint">Espacio / Clic</span>
              <div
                className="announcer-progress"
                style={{
                  background: FACTION_ES[activeBeat.faction].color,
                  animationDuration: `${Math.round(activeBeat.durationMs * speedFactor)}ms`,
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* T2 Enlarged Card Spotlight (with Card Back when hiddenCard is true) */}
      <AnimatePresence>
        {isT2 && activeBeat && activeBeat.tier === 'T2' && (() => {
          const def = activeBeat.cardId ? getCardDef(activeBeat.cardId) : null;
          const sm = def ? SUIT_ES[def.suit] : null;
          return (
            <motion.div
              key={activeBeat.id}
              className="card-spotlight"
              initial={{ opacity: 0, scale: 0.62, y: 110, rotate: -5 }}
              animate={{ opacity: 1, scale: 1.15, y: 0, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.82, y: -36 }}
              transition={{ type: 'spring', stiffness: 290, damping: 23 }}
            >
              {activeBeat.tag && (
                <span className={`spotlight-tag ${activeBeat.isInterrupt ? 'is-interrupt' : ''}`}>
                  {activeBeat.tag}
                </span>
              )}
              {activeBeat.hiddenCard || !def || !sm ? (
                <div className="spotlight-card-frame is-card-back">
                  <div className="card-back-inner">
                    <DeckIconSvg size={32} />
                    <strong>ROOT</strong>
                    <span>Carta Oculta</span>
                  </div>
                </div>
              ) : (
                <div className="spotlight-card-frame">
                  <div className="hc-top" style={{ background: sm.color }}>
                    <SuitBadgeSvg suit={def.suit} size={16} />
                    <span>{sm.label}</span>
                  </div>
                  <div className="spotlight-card-body">
                    <CardArtSvg kind={def.kind} suit={def.suit} itemType={def.itemType} />
                    <strong className="spotlight-card-title">
                      {cardNameEs(activeBeat.cardId!)}
                    </strong>
                    <span className="hc-kind">{CARD_KIND_ES[def.kind] ?? def.kind}</span>
                  </div>
                  <div className="hc-foot">
                    {def.craftCost.length > 0 ? (
                      <span className="hc-cost-pips">
                        {def.craftCost.map((s, i) =>
                          s === 'ANY' ? (
                            <span key={i} className="any-pip">?</span>
                          ) : (
                            <SuitBadgeSvg key={i} suit={s} size={12} />
                          ),
                        )}
                      </span>
                    ) : (
                      <span>Sin costo</span>
                    )}
                    {def.vp ? <span className="hc-vp">+{def.vp} PV</span> : null}
                  </div>
                </div>
              )}
              <div
                className="spotlight-caption"
                style={{ borderLeftColor: FACTION_ES[activeBeat.faction].color }}
              >
                {activeBeat.subtitle}
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* T3 Floating Battle Resolution Overlay */}
      <AnimatePresence>
        {battleOverlay && (
          <motion.div
            key={battleOverlay.battleId}
            className="battle-overlay"
            style={battleStyle}
            initial={{ opacity: 0, scale: 0.9, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <div className="battle-head">
              <span className="battle-head-title">
                <SwordIconSvg size={18} />
                <span>Combate — Claro {clearingNum(battleOverlay.clearingId)}</span>
              </span>
              <button
                type="button"
                className="battle-close-btn"
                onClick={dismissBattleOverlay}
                title="Cerrar resumen de combate"
              >
                ×
              </button>
            </div>

            <div className="battle-sides">
              <div className="battle-side">
                <FactionMeepleSvg faction={battleOverlay.attackerFaction} size={26} />
                <div>
                  <div className="battle-role">Atacante</div>
                  <strong style={{ color: FACTION_ES[battleOverlay.attackerFaction].color }}>
                    {FACTION_ES[battleOverlay.attackerFaction].short}
                  </strong>
                </div>
              </div>
              <span className="battle-vs">VS</span>
              <div className="battle-side">
                <FactionMeepleSvg faction={battleOverlay.defenderFaction} size={26} />
                <div>
                  <div className="battle-role">Defensor</div>
                  <strong style={{ color: FACTION_ES[battleOverlay.defenderFaction].color }}>
                    {FACTION_ES[battleOverlay.defenderFaction].short}
                  </strong>
                </div>
              </div>
            </div>

            {battleOverlay.ambushNote ? (
              <div className="battle-ambush-banner">{battleOverlay.ambushNote}</div>
            ) : (
              battleOverlay.stage === 'AMBUSH' && (
                <div className="battle-step-pill">Ventana de Emboscadas...</div>
              )
            )}

            {battleOverlay.dice ? (
              <motion.div
                className="battle-dice-box"
                key={`${battleOverlay.battleId}-dice`}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <div className="battle-dice-row">
                  <span className="battle-d4-tag" title="Tirada de combate 2d4 (0 a 3)">
                    2d4
                  </span>
                  <img
                    src={TOKEN_SPRITES.battleDie}
                    width={26}
                    height={26}
                    className="sprite-img battle-die-spin"
                    alt=""
                  />
                  <div className="die-face">{battleOverlay.dice[0]}</div>
                  <div className="die-face">{battleOverlay.dice[1]}</div>
                </div>
                <div className="battle-hits-row">
                  <span>
                    Atacante:{' '}
                    <strong style={{ color: FACTION_ES[battleOverlay.attackerFaction].color }}>
                      {pluralEs(battleOverlay.attackerRolledHits, 'golpe', 'golpes')}
                    </strong>
                  </span>
                  <span>
                    Defensor:{' '}
                    <strong style={{ color: FACTION_ES[battleOverlay.defenderFaction].color }}>
                      {pluralEs(battleOverlay.defenderRolledHits, 'golpe', 'golpes')}
                    </strong>
                  </span>
                </div>
              </motion.div>
            ) : null}

            {battleOverlay.modifiers.length > 0 && (
              <div className="battle-mods">
                {battleOverlay.modifiers.map((m) => (
                  <span
                    key={m}
                    className={`battle-mod-pill ${m === 'Guerra de Guerrillas' ? 'is-guerrilla' : ''}`}
                    title={
                      m === 'Guerra de Guerrillas'
                        ? 'Alianza toma el dado mayor al defender'
                        : undefined
                    }
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}

            {(battleOverlay.removedSummary.length > 0 || battleOverlay.vpGained > 0) && (
              <div className="battle-result-box">
                {battleOverlay.removedSummary.map((line, i) => (
                  <span key={i} className="battle-loss-chip">
                    {line}
                  </span>
                ))}
                {battleOverlay.vpGained > 0 && (
                  <span className="battle-vp-chip">+{battleOverlay.vpGained} PV</span>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
